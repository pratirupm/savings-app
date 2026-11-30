import { cn } from '@/lib/utils'

type BrandMarkProps = {
  size?: number
  className?: string
  withBackground?: boolean
}

/**
 * The split rail: needs 40%, wants 20%, savings 40%. The savings segment is
 * sheared to the right, matching the install icon.
 */
export function BrandMark({ size = 32, className, withBackground = false }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      {withBackground ? <rect width="32" height="32" rx="9" fill="#0f1114" /> : null}
      <rect x="9" y="4" width="9" height="10" rx="3" fill="#d8d3c7" />
      <rect x="9" y="14" width="9" height="5" rx="2" fill="#6f7a76" />
      <rect x="13" y="19" width="10" height="9" rx="3" fill="#9ee6c4" />
    </svg>
  )
}
