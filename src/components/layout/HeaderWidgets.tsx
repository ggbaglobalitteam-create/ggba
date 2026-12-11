import ForexTicker from "@/components/layout/ForexTicker";
import WorldClock from "@/components/layout/WorldClock";

export default function HeaderWidgets() {
  return (
    <div className="mx-auto max-w-[1400px] px-3 sm:px-6">
      <div className="grid justify-items-end gap-1 border-t border-white/15 py-1.5">
        <WorldClock />
        <ForexTicker />
      </div>
    </div>
  );
}
