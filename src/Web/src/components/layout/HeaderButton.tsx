import type { ButtonHTMLAttributes, ReactNode } from 'react'

export const HeaderButton = ({
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }) => (
  <button
    className={`action max-sm:gap-1.5 max-sm:px-2.5 max-sm:py-2 max-sm:text-xs ${className}`.trim()}
    {...props}
  >
    {children}
  </button>
)
