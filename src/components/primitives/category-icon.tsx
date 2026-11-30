import {
  Bus,
  Circle,
  CircleEllipsis,
  Clapperboard,
  Gamepad2,
  Home,
  Landmark,
  PlusCircle,
  ReceiptText,
  ShieldCheck,
  ShoppingBag,
  ShoppingBasket,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const ICONS: Record<string, LucideIcon> = {
  Wallet,
  PlusCircle,
  Home,
  ShoppingBasket,
  Zap,
  Bus,
  ReceiptText,
  CircleEllipsis,
  UtensilsCrossed,
  ShoppingBag,
  Clapperboard,
  Gamepad2,
  ShieldCheck,
  TrendingUp,
  Landmark,
}

export const CATEGORY_ICON_OPTIONS = Object.keys(ICONS)

export function CategoryIcon({
  name,
  className,
}: {
  name?: string
  className?: string
}) {
  const Icon = (name && ICONS[name]) || Circle
  return <Icon className={cn('size-4', className)} aria-hidden="true" />
}
