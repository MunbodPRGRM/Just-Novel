import { Suspense } from "react";
import { AppRoot } from "@/components/native/app-root";

/** หน้าเดียวของแอป — Suspense จำเป็นเพราะ AppRoot อ่าน query string ตอน export */
export default function AppPage() {
  return (
    <Suspense>
      <AppRoot />
    </Suspense>
  );
}
