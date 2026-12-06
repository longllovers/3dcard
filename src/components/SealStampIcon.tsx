import { SEAL_DESIGNS } from "@/lib/sealDesigns";
import type { SealStamp } from "@/lib/types";

export default function SealStampIcon({ stamp }: { stamp: SealStamp }) {
  const design = SEAL_DESIGNS[stamp];
  return <svg aria-hidden="true" viewBox="0 0 100 100" className="h-8 w-8 shrink-0">
    <circle cx="50" cy="50" r="47" fill="none" stroke="currentColor" strokeWidth="1" opacity=".45" />
    {design.fill.map((d,i)=><path key={`fill-${i}`} d={d} fill="currentColor" />)}
    {design.stroke.map((d,i)=><path key={`stroke-${i}`} d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />)}
  </svg>;
}
