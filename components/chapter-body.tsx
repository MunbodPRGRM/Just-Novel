"use client";

import { useMemo, type ReactNode } from "react";
import { gradeLetter, type Block, type Line } from "@/lib/markdown";
import {
  DRAFT_NOTE_ID,
  draftNote,
  notesByBlock,
  relocateNote,
  splitBlockText,
  type Note,
} from "@/lib/notes";

type Preview = { block: number; start: number; end: number };

/**
 * เนื้อเรื่องหนึ่งตอน
 *
 * `data-block` คือ index ที่คงที่ของบล็อก — ใช้เป็นสมอของ reading progress
 * กับ notes/highlights (อ่านค่าจาก DOM ได้โดยไม่ต้องส่ง state ลงมา)
 * `id="block-N"` ให้ลิงก์ #block-N จากแผงโน้ตกระโดดมาได้ตรงๆ
 *
 * `preview` คือช่วงที่กำลังลากเลือกอยู่แต่ยังไม่บันทึก — วาดเองเพราะจอสัมผัสปิด
 * selection ของเบราว์เซอร์ทิ้งไปแล้ว (ดู lib/use-selection.ts)
 *
 * ข้อความที่เรนเดอร์ต้องตรงกับ `block.text` ทุกตัวอักษร (รวม \n \t ที่คั่นบรรทัด/ช่อง)
 * ไม่งั้นตำแหน่งไฮไลต์เพี้ยน — สัญลักษณ์ตกแต่งอย่างจุดหน้ารายการจึงวาดด้วย CSS
 */
export function ChapterBody({
  blocks,
  notes,
  preview,
}: {
  blocks: Block[];
  notes: Note[];
  preview?: Preview | null;
}) {
  const byBlock = useMemo(
    () => notesByBlock(preview ? [...notes, draftNote(preview)] : notes),
    [notes, preview],
  );

  const output: ReactNode[] = [];
  for (let at = 0; at < blocks.length; at += 1) {
    const block = blocks[at];
    if (block.box === undefined) {
      output.push(<BlockView key={block.index} block={block} notes={byBlock.get(block.index)} />);
      continue;
    }

    // กล่อง ``` เดียวกันอาจเป็นหลายบล็อก — รวมไว้ในกรอบเดียว
    // ยกเว้นข้อความแจ้งเตือนที่เขียนรวมกล่องกับหน้าสเตตัส แยกออกมาเป็นอีกกรอบ
    const group = [block];
    while (blocks[at + 1]?.box === block.box && blocks[at + 1].alert === block.alert) group.push(blocks[(at += 1)]);
    output.push(
      <div key={block.index} className="md-box" data-alert={block.alert}>
        {group.map((item) => (
          <BlockView key={item.index} block={item} notes={byBlock.get(item.index)} />
        ))}
      </div>,
    );
  }

  return <div className="reading-body mt-8">{output}</div>;
}

function BlockView({ block, notes }: { block: Block; notes?: Note[] }) {
  const anchor = { id: `block-${block.index}`, "data-block": block.index };
  if (block.type === "divider") return <hr {...anchor} />;

  const inline = createInline(block, notes);

  if (block.lines) {
    const content = block.lines.map((line, at) => (
      <span key={line.start} className="md-line" data-kind={line.kind} data-gap={line.gap}>
        {renderLine(block.text, line, inline)}
        {at < block.lines!.length - 1 && (
          <span className="md-hide">{inline(line.end, line.end + 1)}</span>
        )}
      </span>
    ));
    return block.type === "quote" ? (
      <blockquote {...anchor} className="md-box">
        {content}
      </blockquote>
    ) : (
      <div {...anchor} className={block.type === "list" ? "md-list" : undefined}>
        {content}
      </div>
    );
  }

  const content = inline(0, block.text.length);

  if (block.type === "heading") {
    // h1 ในไฟล์ถูกยกไปเป็นชื่อตอนแล้ว หัวข้อในเนื้อหาจึงเริ่มที่ h2
    const level = Math.min(Math.max(block.level ?? 2, 2), 6);
    const Tag = `h${level}` as "h2" | "h3" | "h4" | "h5" | "h6";
    return <Tag {...anchor}>{content}</Tag>;
  }

  if (block.footnote) {
    const { number, source } = block.footnote;
    return (
      <p {...anchor} className="md-footnote" data-number={number}>
        {content}
        {source !== undefined && (
          <a
            href={`#block-${source}`}
            className="md-footnote-back"
            aria-label="กลับไปยังจุดที่อ้างเชิงอรรถ"
          />
        )}
      </p>
    );
  }

  return <p {...anchor}>{content}</p>;
}

type Inline = (start: number, end: number) => ReactNode;

function renderLine(text: string, line: Line, inline: Inline): ReactNode {
  if (line.parts) {
    const bar = line.ratio !== undefined && (
      <span key="bar" className="md-bar" aria-hidden="true">
        <span style={{ width: `${line.ratio * 100}%` }} />
      </span>
    );
    const parts = line.parts.map((part) => (
      <span
        key={part.start}
        className={`md-${part.role}`}
        data-grade={
          part.role === "grade" ? gradeLetter(text.slice(part.start, part.end)) : undefined
        }
      >
        {inline(part.start, part.end)}
      </span>
    ));
    // ค่าพลัง: แถบอยู่หน้าเลข 16/100 ในบรรทัดที่สอง — ช่องทั่วไป (มานา): แถบอยู่ใต้ทั้งบรรทัด
    const barAt =
      line.kind === "stat"
        ? line.parts.findIndex((part) => part.role === "value")
        : parts.length;
    return [...parts.slice(0, barAt), bar, ...parts.slice(barAt)];
  }

  if (line.kind !== "row" && line.kind !== "head") return inline(line.start, line.end);

  let start = line.start;
  return text
    .slice(line.start, line.end)
    .split("\t")
    .map((cell, at) => {
      const from = start;
      const to = from + cell.length;
      start = to + 1;
      return (
        <span
          key={from}
          className="md-cell"
          data-grade={at > 0 && line.kind === "row" ? gradeLetter(cell) : undefined}
        >
          {at > 0 && inline(from - 1, from)}
          {inline(from, to)}
        </span>
      );
    });
}

/** ตัววาดข้อความช่วงหนึ่งของบล็อก พร้อมไฮไลต์และตัวหนา/เอียง */
function createInline(block: Block, notes: Note[] = []): Inline {
  const { text, marks = [], lines = [], refs = [] } = block;
  if (notes.length === 0 && marks.length === 0 && refs.length === 0) {
    return (start, end) => text.slice(start, end);
  }

  const cuts = [
    ...marks.flatMap((mark) => [mark.start, mark.end]),
    ...lines.flatMap((line) => [line.start, line.end]),
    ...lines.flatMap((line) => (line.parts ?? []).map((part) => part.end)),
    ...refs.map((ref) => ref.at),
  ];
  for (let at = text.indexOf("\t"); at !== -1; at = text.indexOf("\t", at + 1)) {
    cuts.push(at, at + 1);
  }
  const segments = splitBlockText(
    text,
    notes.map((note) => relocateNote(text, note)),
    cuts,
  );

  const refsAt = (at: number) =>
    refs
      .filter((ref) => ref.at === at)
      .map((ref) => (
        // ไม่มีข้อความข้างใน (เลขมาจาก CSS) ตำแหน่งไฮไลต์จะได้ไม่เลื่อน
        <a
          key={`ref-${ref.number}`}
          href={`#block-${ref.target}`}
          className="md-ref"
          data-number={ref.number}
          aria-label={`เชิงอรรถ ${ref.number}`}
        />
      ));

  return (from, to) => [
    ...(from === 0 ? refsAt(0) : []),
    ...segments
      .filter((segment) => segment.start >= from && segment.end <= to)
      .flatMap((segment) => {
        let content: ReactNode = segment.text;
        for (const mark of marks) {
          if (mark.start > segment.start || mark.end < segment.end) continue;
          content = mark.type === "strong" ? <strong>{content}</strong> : <em>{content}</em>;
        }

        const { note } = segment;
        const after = refsAt(segment.end);
        if (!note) return [<span key={segment.key}>{content}</span>, ...after];
        // ไม่มี data-note-id เพราะยังไม่ใช่โน้ตจริง — กันไม่ให้แตะแล้วเปิดกล่องแก้โน้ต
        if (note.id === DRAFT_NOTE_ID) {
          return [
            <mark key={segment.key} data-draft>
              {content}
            </mark>,
            ...after,
          ];
        }
        return [
          <mark
            key={segment.key}
            data-note-id={note.id}
            data-color={note.color}
            data-note={note.note.length > 0}
          >
            {content}
          </mark>,
          ...after,
        ];
      }),
  ];
}
