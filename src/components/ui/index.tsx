import * as React from "react";
import Link from "next/link";
import { Inbox } from "lucide-react";
import { cn } from "@/lib/cn";
import { TableScroll } from "./table-scroll";
import { statusLabel, statusTone, type BadgeTone } from "@/lib/labels";

// ===========================================================================
// 경량 UI 프리미티브 (shadcn 스타일, Tailwind 기반)
// ===========================================================================

// --- Button -------------------------------------------------------------
type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

const btnBase =
  "ui-button inline-flex max-w-full items-center justify-center gap-2 rounded-xl text-center font-semibold transition active:scale-[.98] disabled:opacity-50 disabled:pointer-events-none";
const btnVariants: Record<ButtonVariant, string> = {
  primary:
    "bg-brand-purple text-white shadow-[0_4px_12px_#693aea1a] hover:bg-[#532bd9]",
  secondary: "bg-[var(--tint)] text-[#5834db] hover:bg-[#e7e1ff]",
  outline: "border border-[#dcdce9] bg-white text-[var(--ink)] hover:border-[#c9bcff] hover:bg-[#faf9ff]",
  ghost: "text-[var(--muted)] hover:bg-[var(--tint)] hover:text-brand-purple",
  danger: "bg-red-600 text-white hover:bg-red-700",
};
const btnSizes: Record<ButtonSize, string> = {
  sm: "min-h-9 px-3 py-1.5 text-sm",
  md: "min-h-11 px-4 py-2.5 text-sm",
  lg: "min-h-12 px-6 py-3 text-base",
};

export const Button = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }
>(function Button({ variant = "primary", size = "md", className, ...props }, ref) {
  return (
    <button
      ref={ref}
      className={cn(btnBase, btnVariants[variant], btnSizes[size], className)}
      {...props}
    />
  );
});

export function LinkButton({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
}: {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(btnBase, btnVariants[variant], btnSizes[size], className)}
    >
      {children}
    </Link>
  );
}

// --- Card ---------------------------------------------------------------
export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "ui-card min-w-0 rounded-[18px] border border-[var(--line)] bg-white p-4 shadow-[0_3px_10px_#25285505] sm:p-6",
        className
      )}
    >
      {children}
    </div>
  );
}

export function StatCard({
  label,
  value,
  accent = "purple",
}: {
  label: string;
  value: string;
  accent?: "purple" | "pink" | "yellow" | "gray";
}) {
  return (
    <div className="ui-stat" data-accent={accent}>
      <div>{label}</div>
      <strong>{value}</strong>
    </div>
  );
}

// --- Inputs -------------------------------------------------------------
export function Label({
  children,
  htmlFor,
  required,
}: {
  children: React.ReactNode;
  htmlFor?: string;
  required?: boolean;
}) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-[#38384f]">
      {children}
      {required && <span className="ml-0.5 text-red-500">*</span>}
    </label>
  );
}

const inputCls =
  "ui-input min-h-11 w-full min-w-0 max-w-full rounded-xl border border-[#dadbe8] bg-white px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[#86869b] focus:border-brand-purple focus:outline-none focus:ring-[3px] focus:ring-brand-purple/15 disabled:bg-[var(--canvas)]";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cn(inputCls, className)} {...props} />;
});

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, ...props }, ref) {
  return (
    <textarea ref={ref} className={cn(inputCls, "min-h-[90px]", className)} {...props} />
  );
});

// 기본 화살표를 감춘(appearance-none) 선택 상자에 화살표 아이콘 표시
const SELECT_ARROW =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5 6 6.5l5-5' fill='none' stroke='%236b7280' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\")";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(function Select({ className, children, ...props }, ref) {
  return (
    <select
      ref={ref}
      className={cn(inputCls, "appearance-none bg-no-repeat pr-9", className)}
      {...props}
      style={{ backgroundImage: SELECT_ARROW, backgroundPosition: "right 0.75rem center", backgroundSize: "12px", ...props.style }}
    >
      {children}
    </select>
  );
});

export function Field({
  label,
  htmlFor,
  required,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  // htmlFor 를 주지 않은 경우: 자식 중 첫 입력 요소(Input/Select/Textarea/input…)에 id 를 연결해 라벨-입력 관계를 만든다 (스크린리더·라벨 클릭)
  const autoId = React.useId();
  let linkedFor = htmlFor;
  let content: React.ReactNode = children;
  if (!htmlFor) {
    let linked = false;
    content = React.Children.map(children, (child) => {
      if (linked || !React.isValidElement(child)) return child;
      const el = child as React.ReactElement<{ id?: string; type?: string }>;
      const t = el.type;
      const isField = t === "input" || t === "select" || t === "textarea" || t === Input || t === Textarea || t === Select;
      if (!isField || el.props.type === "hidden") return child;
      linked = true;
      if (el.props.id) { linkedFor = el.props.id; return child; }
      linkedFor = `f${autoId.replace(/:/g, "")}`;
      return React.cloneElement(el, { id: linkedFor });
    });
  }
  return (
    <div className={cn("min-w-0", className)}>
      <Label htmlFor={linkedFor} required={required}>
        {label}
      </Label>
      {content}
      {hint && <p className="mt-1.5 text-xs leading-5 text-[var(--muted)]">{hint}</p>}
    </div>
  );
}

// --- Badge --------------------------------------------------------------
const toneCls: Record<BadgeTone, string> = {
  gray: "bg-gray-100 text-gray-700",
  green: "bg-green-100 text-green-700",
  yellow: "bg-yellow-100 text-yellow-800",
  red: "bg-red-100 text-red-700",
  blue: "bg-blue-100 text-blue-700",
  purple: "bg-[var(--tint)] text-[#5834db]",
};

export function Badge({
  children,
  tone = "gray",
  className,
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold",
        toneCls[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/** 상태값 문자열 -> 한글 뱃지 */
export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={statusTone(status)}>{statusLabel(status)}</Badge>;
}

// --- Table --------------------------------------------------------------
type TablePart = { children?: React.ReactNode };

// 한 행의 열 제목을 모바일에서도 그대로 사용한다. 같은 폼을 두 번 렌더링하지 않는다.
function labeledRows(children: React.ReactNode) {
  const head = React.Children.toArray(children).find(
    (node): node is React.ReactElement<TablePart> => React.isValidElement(node) && node.type === "thead"
  );
  const headerRow = head?.props.children;
  if (!React.isValidElement<TablePart>(headerRow) || headerRow.type !== "tr") return children;
  const labels = React.Children.toArray(headerRow.props.children).map((cell) =>
    React.isValidElement<TablePart>(cell) ? cell.props.children : null
  );
  return React.Children.map(children, section => {
    if (!React.isValidElement<TablePart>(section) || section.type !== "tbody") return section;
    return React.cloneElement(section, {}, React.Children.map(section.props.children, row => {
      if (!React.isValidElement<TablePart>(row) || row.type !== "tr") return row;
      return React.cloneElement(row, {}, React.Children.map(row.props.children, (cell, index) =>
        React.isValidElement<{ label?: React.ReactNode }>(cell) && cell.type === Td
          ? React.cloneElement(cell, { label: labels[index] })
          : cell
      ));
    }));
  });
}

export function Table({ children }: { children: React.ReactNode }) {
  return (
    <TableScroll>
      <table className="ui-table w-full text-left text-sm">{labeledRows(children)}</table>
    </TableScroll>
  );
}
export function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <th scope="col" className={cn("whitespace-nowrap px-4 py-3 font-semibold text-[var(--muted)]", className)}>
      {children}
    </th>
  );
}
export function Td({ children, className, label }: { children?: React.ReactNode; className?: string; label?: React.ReactNode }) {
  return (
    <td className={cn("whitespace-nowrap border-t border-gray-100 px-4 py-3 text-[#39394f]", className)}>
      {label && <span aria-hidden="true" className="ui-cell-label">{label}</span>}
      <div className="ui-cell-value">{children}</div>
    </td>
  );
}

// --- Empty state --------------------------------------------------------
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#dcdbea] bg-white px-4 py-9 text-center sm:px-6 sm:py-14">
      <div className="ui-empty grid h-14 w-14 place-items-center rounded-2xl bg-[var(--tint)] text-brand-purple"><Inbox size={28} strokeWidth={1.7} /></div>
      <h3 className="mt-3 text-base font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm leading-relaxed text-[var(--muted)]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// --- Section heading ----------------------------------------------------
export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="ui-heading mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <div className="min-w-0">
        <h1 className="text-[clamp(24px,2.2vw,32px)] font-extrabold leading-[1.3] tracking-[-.045em]">{title}</h1>
        {description && <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)] sm:text-[15px]">{description}</p>}
      </div>
      {action && <div className="min-w-0 max-w-full">{action}</div>}
    </div>
  );
}
