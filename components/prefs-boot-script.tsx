import { PREFS_KEY } from "@/lib/storage-keys";

/**
 * ทำสิ่งเดียวกับ applyPrefs() ใน lib/prefs.ts แต่รันก่อน React hydrate
 * — ถ้าไม่มีตัวนี้ คนที่ตั้งโหมดกลางคืนไว้จะเจอจอขาววาบทุกครั้งที่โหลดหน้า
 */
const SCRIPT = `(function(){try{
var p=JSON.parse(localStorage.getItem(${JSON.stringify(PREFS_KEY)})||"{}")||{};
var r=document.documentElement;
var t=/^(light|sepia|dark|black)$/.test(p.theme)?p.theme:(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");
var d=t==="dark"||t==="black";
r.classList.toggle("dark",d);
r.dataset.theme=t;
r.style.setProperty("color-scheme",d?"dark":"light");
if(typeof p.darkText==="number")r.style.setProperty("--reading-dark-text",p.darkText+"%");
if(typeof p.fontSize==="number")r.style.setProperty("--reading-size",p.fontSize+"px");
if(typeof p.lineHeight==="number"&&!(p.lineHeight===2&&p.paragraphGap===undefined))r.style.setProperty("--reading-leading",String(p.lineHeight));
if(typeof p.paragraphGap==="number")r.style.setProperty("--reading-gap",p.paragraphGap+"em");
if(typeof p.margin==="number")r.style.setProperty("--reading-margin",p.margin+"px");
r.dataset.readingFont=p.font==="sans"?"sans":"serif";
var c=getComputedStyle(r).getPropertyValue("--background").trim();
if(c){var m=document.querySelector('meta[name="theme-color"]');
if(!m){m=document.createElement("meta");m.name="theme-color";document.head.appendChild(m);}
m.content=c;}
}catch(e){}})();`;

export function PrefsBootScript() {
  return <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />;
}
