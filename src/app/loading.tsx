import React from "react";

export default function GlobalLoading() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      <div className="h-1 w-full bg-blue-600/20 overflow-hidden">
        <div className="h-full w-1/3 bg-blue-600 animate-pulse rounded-r-full" />
      </div>
      <div className="max-w-7xl mx-auto w-full p-6 md:p-10 space-y-6 animate-pulse">
        <div className="h-8 w-56 rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-44 w-full rounded-3xl bg-slate-200/80 dark:bg-slate-800/80" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
