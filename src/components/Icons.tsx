import React from 'react';
import { ShieldCheck } from 'lucide-react';

export const BrandMark: React.FC<{ className?: string }> = ({ className = 'h-8 w-8' }) => (
  <div
    className={`inline-flex shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm ring-1 ring-teal-800/10 ${className}`}
    aria-hidden="true"
  >
    <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
  </div>
);
