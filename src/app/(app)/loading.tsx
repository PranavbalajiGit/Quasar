export default function AppLoading() {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-7 sm:px-8 sm:py-9 lg:px-10" role="status" aria-busy="true" aria-label="Loading">
      <div className="mb-6 space-y-3">
        <div className="skeleton h-3 w-24" />
        <div className="skeleton h-9 w-[min(420px,70%)]" />
        <div className="skeleton h-3.5 w-[min(560px,90%)]" />
      </div>
      <div className="mb-5 grid grid-cols-2 gap-0 overflow-hidden rounded-[var(--radius-md)] border border-line bg-surface sm:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="border-line px-4 py-3 [&:not(:last-child)]:border-r">
            <div className="skeleton h-2.5 w-16" />
            <div className="skeleton mt-2 h-6 w-10" />
          </div>
        ))}
      </div>
      <div className="mb-5 flex gap-2">
        <div className="skeleton h-8 w-20" />
        <div className="skeleton h-8 w-24" />
        <div className="skeleton h-8 w-16" />
      </div>
      <div className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-surface">
        {[0, 1, 2, 3, 4].map((index) => (
          <div key={index} className="border-t border-line px-5 py-5 first:border-t-0">
            <div className="skeleton h-3 w-40" />
            <div className="skeleton mt-3 h-5 w-[min(520px,82%)]" />
            <div className="skeleton mt-2 h-3.5 w-full max-w-[640px]" />
            <div className="skeleton mt-1.5 h-3.5 w-[min(480px,65%)]" />
          </div>
        ))}
      </div>
    </div>
  );
}
