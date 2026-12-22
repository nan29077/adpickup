import Link from "next/link";
import { Badge, Card, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { launchReadiness, type ReadinessItem } from "@/lib/launch-readiness";

export const dynamic = "force-dynamic";

const BADGE = {
  todo: { tone: "red", label: "준비 필요" },
  check: { tone: "yellow", label: "직접 확인" },
  optional: { tone: "gray", label: "선택" },
  done: { tone: "green", label: "준비 완료" },
} as const;
const ORDER: ReadinessItem["state"][] = ["todo", "check", "optional", "done"];

export default async function LaunchPage() {
  await requireAdmin();
  const items = launchReadiness(getDb()).sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state));
  const todo = items.filter((i) => i.state === "todo").length;
  return (
    <div className="space-y-6">
      <PageHeader title="오픈 준비" description={todo > 0 ? `오픈 전에 꼭 필요한 항목이 ${todo}개 남았습니다.` : "꼭 필요한 설정을 모두 마쳤습니다. 직접 확인할 항목을 살펴보세요."} />
      <Card className="p-0">
        <ul className="divide-y divide-gray-100">
          {items.map((item) => (
            <li key={item.title} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:gap-5">
              <div className="w-20 shrink-0"><Badge tone={BADGE[item.state].tone}>{BADGE[item.state].label}</Badge></div>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-bold text-gray-900">{item.title}</h2>
                <p className="mt-0.5 break-keep text-sm leading-6 text-gray-600">{item.detail}</p>
              </div>
              {item.link && <Link href={item.link.href} className="shrink-0 text-sm font-semibold text-brand-purple hover:underline">{item.link.label}</Link>}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
