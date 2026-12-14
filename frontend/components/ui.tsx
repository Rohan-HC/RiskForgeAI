import { Slot } from "@radix-ui/react-slot";
import * as Dialog from "@radix-ui/react-dialog";
import { cva, type VariantProps } from "class-variance-authority";
import {
  X,
  ChevronDown,
  CheckCircle2,
  CircleDashed,
  CircleX,
} from "lucide-react";
import { twMerge } from "tailwind-merge";
import type { ComponentProps, ReactNode } from "react";
import type { Bundle, Experiment, Index, Trial } from "@/lib/data";

// shadcn/ui button and dialog, adapted to the console's density and palette.
const variants = cva(
  "button inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors disabled:opacity-50",
  {
    variants: {
      variant: { primary: "primary", outline: "outlineBtn", ghost: "ghost" },
    },
    defaultVariants: { variant: "outline" },
  },
);
export function Button({
  variant,
  asChild,
  className,
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof variants> & { asChild?: boolean }) {
  const C = asChild ? Slot : "button";
  return <C className={twMerge(variants({ variant }), className)} {...props} />;
}
export function Modal({
  title,
  trigger,
  children,
  open,
  onOpenChange,
  drawer = false,
}: {
  title: string;
  trigger: ReactNode;
  children: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  drawer?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          aria-describedby={undefined}
          className={drawer ? "drawer" : "modal"}
        >
          <div className="row">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" aria-label="Close">
                <X />
              </Button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Select({
  label,
  value,
  change,
  children,
  icon,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
  children: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="select">
      {icon}
      <select
        value={value}
        aria-label={label}
        onChange={(e) => change(e.target.value)}
      >
        {children}
      </select>
      <ChevronDown size={14} />
    </div>
  );
}
export function Verdict({ value }: { value: string }) {
  const Icon =
    value === "PASS" ? CheckCircle2 : value === "FAIL" ? CircleX : CircleDashed;
  return (
    <span className={"verdict " + value}>
      <Icon />
      {value}
    </span>
  );
}
export type View = {
  e: Experiment;
  b: Bundle;
  index: Index;
  trial?: Trial;
  go: (page: string, id?: string, trial?: string) => void;
  reload: () => void;
};
export function Empty({ children }: { children: ReactNode }) {
  return <div className="panel empty">{children}</div>;
}
