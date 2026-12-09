import React from 'react';

interface StudentPageHeaderProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}

export const StudentPageHeader: React.FC<StudentPageHeaderProps> = ({
  icon,
  title,
  description,
  actions,
}) => {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          {icon}
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
            {title}
          </h1>
          {description ? (
            <p className="mt-1 text-sm font-normal text-slate-500">{description}</p>
          ) : null}
        </div>
      </div>

      {actions ? (
        <div className="flex flex-wrap shrink-0 items-center gap-2.5">{actions}</div>
      ) : null}
    </header>
  );
};
