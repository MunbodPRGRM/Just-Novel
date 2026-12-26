/**
 * ตัวแปลง markdown ของเนื้อเรื่อง — รองรับเฉพาะที่ไฟล์นิยายใช้จริง
 * (หัวข้อ, เส้นคั่น, ตัวหนา/เอียง, รายการ, `>` พร้อมตารางข้างใน, กล่อง ``` หรือ ~~~, เชิงอรรถ)
 *
 * กติกาสำคัญ: `text` ของบล็อกต้องตรงกับ textContent ที่เรนเดอร์ออกมาทุกตัวอักษร
 * เพราะไฮไลต์เก็บตำแหน่งเป็นลำดับตัวอักษร — มาร์กอัปจึงถูกตัดออกจาก `text`
 * แล้วเก็บแยกเป็นช่วง (`marks`, `lines`) แทน
 */

export type InlineMark = { start: number; end: number; type: "strong" | "em" };

/** จุดอ้างเชิงอรรถ `[^id]` — ไม่กินตัวอักษรใน `text` เลขวาดด้วย CSS */
export type FootnoteRef = { at: number; number: number; target: number };

/**
 * ชิ้นส่วนในบรรทัดของกล่องสเตตัส ต่อกันครบทั้งบรรทัดเสมอ
 * `hide` คือเครื่องหมาย (ขีดหน้า วงเล็บ โคลอน) ที่ซ่อนด้วย CSS แต่ยังอยู่ในข้อความ
 */
export type LinePart = {
  start: number;
  end: number;
  role: "hide" | "label" | "value" | "grade" | "action";
};

/** หนึ่งบรรทัดในบล็อกที่ต้องคงการขึ้นบรรทัดไว้ — แถวตารางคั่นช่องด้วย \t */
export type Line = {
  start: number;
  end: number;
  kind:
    | "text"
    | "item"
    | "row"
    | "head"
    // เฉพาะในกล่อง ```
    | "title"
    | "section"
    | "alert"
    | "stat"
    | "field";
  parts?: LinePart[];
  /** สัดส่วน 0-1 ของค่าแบบ 16/100 — วาดเป็นแถบ */
  ratio?: number;
  /** มีบรรทัดว่างคั่นก่อนหน้า */
  gap?: boolean;
};

/**
 * หนึ่งย่อหน้า/หัวข้อในตอน — `index` คือลำดับที่คงที่ตราบใดที่ไฟล์ .md ไม่ถูกแก้
 * ใช้เป็นจุดอ้างอิงของ reading progress กับ notes/highlights
 */
export type Block = {
  index: number;
  type: "heading" | "paragraph" | "divider" | "list" | "quote" | "box" | "footnote";
  text: string;
  /** ระดับหัวข้อ (1-6) เฉพาะ type === "heading" */
  level?: number;
  marks?: InlineMark[];
  lines?: Line[];
  /**
   * เลขกล่อง ``` ที่บล็อกนี้อยู่ — กล่องที่มีบรรทัดว่างข้างในเป็นหลายบล็อก
   * (index จะได้ไม่เลื่อน) แล้วค่อยรวมเป็นกรอบเดียวตอนเรนเดอร์
   */
  box?: number;
  /** ทั้งบล็อกเป็นข้อความแจ้งเตือนของระบบเกม — แยกกรอบจากหน้าสเตตัส */
  alert?: boolean;
  refs?: FootnoteRef[];
  /** เฉพาะ type === "footnote": เลข และ index ของย่อหน้าที่อ้างถึง */
  footnote?: { number: number; source?: number };
};

const DIVIDER = /^([-*_])(?:[ \t]*\1){2,}$/;
const FENCE = /^(?:```|~~~[ \t]*(?:\n|$))/;
const ITEM = /^[-*]\s+/;
const FOOTNOTE = /^\[\^([^\]\s]+)\]:\s+/;
const TABLE_RULE = /^\|(?:\s*:?-+:?\s*\|)+$/;

const GRADE = /^[SABCDEF][+-]?$/;

/** เกรดตัวอักษรแบบ "D+" → "D" (ไว้เลือกสี) ไม่ใช่เกรดคืน undefined */
export function gradeLetter(text: string): string | undefined {
  return GRADE.test(text) ? text[0] : undefined;
}

/** ตัด ** และ * ออกจากข้อความ แล้วจดช่วงไว้ (`offset` = ตำแหน่งเริ่มในบล็อก) */
function parseInline(source: string, offset = 0): { text: string; marks: InlineMark[] } {
  const marks: InlineMark[] = [];
  let text = "";
  let last = 0;

  for (const match of Array.from(
    source.matchAll(/\*\*([^\s*](?:[^*]*[^\s*])?)\*\*|\*([^\s*](?:[^*]*[^\s*])?)\*/g),
  )) {
    text += source.slice(last, match.index);
    const start = offset + text.length;
    text += match[1] ?? match[2];
    marks.push({
      start,
      end: offset + text.length,
      type: match[1] !== undefined ? "strong" : "em",
    });
    last = match.index! + match[0].length;
  }

  return { text: text + source.slice(last), marks };
}

/** ย่อหน้าธรรมดา: ตัวหนา/เอียง + จุดอ้างเชิงอรรถ (เฉพาะที่มีคำอธิบายในตอนเดียวกัน) */
function parseParagraph(source: string, notes: Map<string, Footnote>, index: number) {
  const refs: FootnoteRef[] = [];
  const marks: InlineMark[] = [];
  let text = "";

  for (const piece of source.split(/(\[\^[^\]\s]+\])/)) {
    const note = piece.startsWith("[^") ? notes.get(piece.slice(2, -1)) : undefined;
    if (note) {
      note.source ??= index;
      refs.push({ at: text.length, number: note.number, target: note.target });
      continue;
    }
    const parsed = parseInline(piece, text.length);
    text += parsed.text;
    marks.push(...parsed.marks);
  }

  return refs.length > 0 ? { text, marks, refs } : { text, marks };
}

type Footnote = { number: number; target: number; source?: number };

/**
 * แยกหน้าที่ของแต่ละบรรทัดในกล่องสเตตัสจากรูปแบบที่เขียนไว้ในไฟล์
 * บรรทัดที่ไม่เข้ารูปแบบไหนเลยแสดงเป็นข้อความธรรมดา
 */
function styleBoxLines(text: string, lines: Line[]): Line[] {
  const rows = lines.map((line) => text.slice(line.start, line.end));

  return lines.map((line, at) => {
    const row = rows[at];
    const next = rows[at + 1];

    /** ชิ้นส่วนตามลำดับ [ข้อความ, หน้าที่] → ช่วงตัวอักษร */
    const split = (pieces: [string, LinePart["role"]][]) => {
      let start = line.start;
      return pieces.map(([piece, role]) => {
        const part = { start, end: start + piece.length, role };
        start = part.end;
        return part;
      });
    };

    if (/^\[.*\]$/.test(row)) {
      // หัวกล่องมีรายละเอียดตามมา ส่วนข้อความแจ้งเตือนอยู่โดดๆ หรือเรียงต่อกัน
      const title =
        next !== undefined && !next.startsWith("[") && !/(?:!|\.{3}|…)\]$/.test(row);
      return { ...line, kind: title ? "title" : "alert" };
    }

    if (row.startsWith("◈") || row.endsWith(":")) return { ...line, kind: "section" };

    const stat = row.match(/^(– )([^/]+)( \()([SABCDEF][+-]?|O|-)(\))(?:(: )(\d+)\/(\d+)( )(\[.+\]))?$/);
    if (stat) {
      const pieces: [string, LinePart["role"]][] = [
        [stat[1], "hide"],
        [stat[2], "label"],
        [stat[3], "hide"],
        [stat[4], "grade"],
        [stat[5], "hide"],
      ];
      if (stat[6] === undefined) return { ...line, kind: "stat", parts: split(pieces) };
      pieces.push(
        [stat[6], "hide"],
        [`${stat[7]}/${stat[8]}`, "value"],
        [stat[9], "hide"],
        [stat[10], "action"],
      );
      return {
        ...line,
        kind: "stat",
        parts: split(pieces),
        ratio: toRatio(stat[7], stat[8]),
      };
    }

    if (row.startsWith("– ")) {
      return { ...line, kind: "item", parts: split([["– ", "hide"], [row.slice(2), "label"]]) };
    }

    const field = row.match(/^([^:]{1,30})(: )(.+)$/);
    if (field) {
      const range = field[3].match(/^(\d+)\/(\d+)$/);
      return {
        ...line,
        kind: "field",
        parts: split([
          [field[1], "label"],
          [field[2], "hide"],
          [field[3], "value"],
        ]),
        ratio: range ? toRatio(range[1], range[2]) : undefined,
      };
    }

    return { ...line, kind: next?.startsWith("– ") ? "section" : "text" };
  });
}

function toRatio(value: string, max: string): number {
  return Number(max) > 0 ? Math.min(1, Number(value) / Number(max)) : 0;
}

function parseLines(
  source: { text: string; kind: Line["kind"]; gap?: boolean }[],
  inline: boolean,
): Pick<Block, "text" | "marks" | "lines"> {
  const lines: Line[] = [];
  const marks: InlineMark[] = [];
  let text = "";

  for (const line of source) {
    if (lines.length > 0) text += "\n";
    const parsed = inline
      ? parseInline(line.text, text.length)
      : { text: line.text, marks: [] };
    const start = text.length;
    text += parsed.text;
    marks.push(...parsed.marks);
    lines.push({ start, end: text.length, kind: line.kind, gap: line.gap });
  }

  return { text, marks, lines };
}

function parseQuote(rows: string[]) {
  const lines: Parameters<typeof parseLines>[0] = [];
  let gap = false;

  rows.forEach((raw, at) => {
    const row = raw.replace(/^>\s?/, "").trim();
    if (row === "") {
      gap = lines.length > 0;
      return;
    }
    if (TABLE_RULE.test(row)) return;

    if (/^\|.*\|$/.test(row)) {
      const next = (rows[at + 1] ?? "").replace(/^>\s?/, "").trim();
      const cells = row.slice(1, -1).split("|").map((cell) => cell.trim());
      lines.push({
        text: cells.join("\t"),
        kind: TABLE_RULE.test(next) ? "head" : "row",
        gap,
      });
    } else {
      lines.push({ text: row, kind: "text", gap });
    }
    gap = false;
  });

  return parseLines(lines, true);
}

/** แปลง markdown ดิบเป็นบล็อกที่มี index คงที่ + ดึงชื่อตอนจากหัวข้อ h1 บรรทัดแรก */
export function parseChapterBody(source: string): { title?: string; blocks: Block[] } {
  const chunks = source
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  let title: string | undefined;
  const blocks: Block[] = [];
  let index = 0;
  let box = 0;
  let inBox = false;

  // เลขเชิงอรรถเรียงตามลำดับที่อ้างในเนื้อเรื่อง — ต้องรู้ก่อนว่ามีคำอธิบายของอันไหนบ้าง
  const defined = new Set(chunks.flatMap((chunk) => chunk.match(FOOTNOTE)?.[1] ?? []));
  const footnotes = new Map<string, Footnote>();
  if (defined.size > 0) {
    for (const chunk of chunks) {
      const body = chunk.replace(FOOTNOTE, "");
      for (const match of Array.from(body.matchAll(/\[\^([^\]\s]+)\]/g))) {
        if (!defined.has(match[1]) || footnotes.has(match[1])) continue;
        footnotes.set(match[1], { number: footnotes.size + 1, target: -1 });
      }
    }
    defined.forEach((id) => {
      if (!footnotes.has(id)) footnotes.set(id, { number: footnotes.size + 1, target: -1 });
    });
  }

  for (const chunk of chunks) {
    const rows = chunk.split("\n").map((row) => row.trim());

    if (inBox || FENCE.test(chunk)) {
      if (!inBox) box += 1;
      if (rows.filter((row) => FENCE.test(row)).length % 2 === 1) inBox = !inBox;

      const content = rows.filter((row) => !FENCE.test(row));
      // ก้อนที่มีแต่ ``` ไม่ต้องแสดง แต่ยังกินเลข index ไว้ ย่อหน้าถัดไปจะได้ไม่เลื่อน
      if (content.length > 0) {
        const parsed = parseLines(
          content.map((text) => ({ text, kind: "text" as const })),
          false,
        );
        const lines = styleBoxLines(parsed.text, parsed.lines ?? []);
        blocks.push({
          index,
          type: "box",
          box,
          alert: lines.every((line) => line.kind === "alert"),
          ...parsed,
          lines,
        });
      }
      index += 1;
      continue;
    }

    if (DIVIDER.test(chunk)) {
      blocks.push({ index: index++, type: "divider", text: "" });
      continue;
    }

    const heading = chunk.match(/^(#{1,6})\s+([\s\S]*)$/);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2].trim();
      // h1 ตัวแรกถือเป็นชื่อตอน แสดงเป็นหัวเรื่องของหน้าแทน ไม่ซ้ำในเนื้อหา
      if (level === 1 && title === undefined) {
        title = text;
        continue;
      }
      blocks.push({ index: index++, type: "heading", level, ...parseInline(text) });
      continue;
    }

    if (rows.every((row) => row.startsWith(">"))) {
      blocks.push({ index: index++, type: "quote", ...parseQuote(rows) });
      continue;
    }

    if (ITEM.test(chunk)) {
      const items = rows.map((row) =>
        ITEM.test(row)
          ? { text: row.replace(ITEM, ""), kind: "item" as const }
          : { text: row, kind: "text" as const },
      );
      blocks.push({ index: index++, type: "list", ...parseLines(items, true) });
      continue;
    }

    const definition = chunk.match(FOOTNOTE);
    const footnote = definition && footnotes.get(definition[1]);
    if (footnote) {
      footnote.target = index;
      blocks.push({
        index: index++,
        type: "footnote",
        footnote,
        ...parseInline(chunk.replace(FOOTNOTE, "").replace(/\n+/g, " ")),
      });
      continue;
    }

    blocks.push({
      index,
      type: "paragraph",
      ...parseParagraph(chunk.replace(/\n+/g, " "), footnotes, index),
    });
    index += 1;
  }

  // คำอธิบายมักอยู่ท้ายตอน หลังจุดอ้าง — เติมปลายทางเมื่ออ่านครบแล้ว
  const targets = new Map(
    Array.from(footnotes.values(), (note) => [note.number, note.target]),
  );
  for (const block of blocks) {
    for (const ref of block.refs ?? []) ref.target = targets.get(ref.number) ?? ref.target;
  }

  return { title, blocks };
}
