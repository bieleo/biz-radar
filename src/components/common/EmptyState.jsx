export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 px-6 py-12 text-center">
      {Icon && (
        <span className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-[#E6FBF7] text-[#0F766E]">
          <Icon className="h-5 w-5" />
        </span>
      )}
      <p className="font-heading text-sm font-semibold text-primary">{title}</p>
      {children && <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}