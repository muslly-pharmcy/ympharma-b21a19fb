import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/context/AuthContext'
import { useGuestCart } from '@/lib/use-guest-cart'
import { useTheme } from '@/context/ThemeContext'
import { supabase } from '@/integrations/supabase/client'
import { listCart } from '@/lib/cart.functions'
import { isCurrentUserAdmin } from '@/lib/admin-orders.functions'
import { WEBSITE_BRAND } from '@/shared/branding'
import { SectionsMenu } from '@/shared/components/SectionsMenu'
import {
  Sun, Moon, Bell, MessageSquare, LogOut,
  Stethoscope, Search, ShoppingCart, Store, ClipboardList, Gauge,
} from 'lucide-react'
import { useState } from 'react'


export default function Navbar() {
  const { user, isAuthenticated } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [showNotifications, setShowNotifications] = useState(false)
  const [showProfile, setShowProfile] = useState(false)

  const guestItems = useGuestCart()
  const { data: cartItems } = useQuery({
    queryKey: ['cart', 'items', user?.id],
    queryFn: () => listCart(),
    enabled: !!user && isAuthenticated,
    staleTime: 30_000,
  })
  const cartCount = (isAuthenticated ? cartItems?.reduce((n, it) => n + (it.quantity ?? 0), 0) ?? 0 : 0)
    + guestItems.reduce((n, it) => n + it.quantity, 0)

  const { data: isAdmin } = useQuery({
    queryKey: ['is-admin'],
    queryFn: () => isCurrentUserAdmin(),
    enabled: isAuthenticated,
    staleTime: 5 * 60_000,
  })

  const displayName = (user?.user_metadata as { name?: string } | undefined)?.name ?? user?.email ?? ''
  const avatar =
    (user?.user_metadata as { avatar_url?: string } | undefined)?.avatar_url ??
    `https://api.dicebear.com/7.x/personas/svg?seed=${user?.id ?? 'guest'}&backgroundColor=D9EEEB&clothingColor=0F766E&hair=short01&facialHair=none&body=squared`


  async function handleSignOut() {
    await queryClient.cancelQueries()
    queryClient.clear()
    await supabase.auth.signOut()
    await navigate({ to: '/auth', replace: true })
  }

  return (
    <nav className="fixed top-0 right-0 left-0 z-50 h-16 musally-chrome border-b backdrop-blur-xl">
      <div className="musally-header-row mx-auto flex h-full max-w-[1920px] items-center justify-between gap-2 px-2 sm:px-3 md:px-5">
        <Link to="/" className="flex shrink-0 items-center gap-2 md:gap-3">
          <img
            src={WEBSITE_BRAND.logo}
            alt={WEBSITE_BRAND.nameAr}
            width={208}
            height={153}
            className="musally-wordmark h-11 w-[3.8rem] shrink-0 object-contain sm:h-14 sm:w-[4.8rem]"
          />
          <span className="musally-display hidden truncate text-sm font-bold min-[1520px]:block">صيدلية المصلي</span>
        </Link>




        <div className={`hidden items-center gap-1 lg:gap-2 ${isAuthenticated ? 'xl:flex' : 'md:flex'}`}>
          <Link to="/" className="musally-nav-link">الرئيسية</Link>
          <Link to="/women-care" className="musally-nav-link">العناية الشخصية</Link>
          <a href="https://guide.muslly.com/" target="_blank" rel="noopener noreferrer" className="musally-nav-link">دليل الدواء اليمني</a>
          {isAuthenticated && (
          <Link
            to="/medical-directory"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm text-current hover:bg-primary/5 hover:text-primary transition-colors"
          >
            <Stethoscope className="w-4 h-4" />
            <span>الدليل الطبي</span>
          </Link>
          )}
          <Link
            to="/shop" search={{ page: 1 }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm text-current hover:bg-primary/5 hover:text-primary transition-colors"
          >
            <Store className="w-4 h-4" />
            <span>المتجر</span>
          </Link>
          {isAuthenticated && (
          <Link
            to="/catalog"
            search={{ page: 1 }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm text-current hover:bg-primary/5 hover:text-primary transition-colors"
          >
            <Search className="w-4 h-4" />
            <span>الكتالوج</span>
          </Link>
          )}
        </div>

        <div className="flex min-w-0 items-center gap-0.5 sm:gap-1 md:gap-2">
          <button
            onClick={toggleTheme}
            className="p-2.5 rounded-xl hover:bg-gray-100 transition-colors"
            title="تبديل الوضع"
            aria-label="تبديل الوضع"
            aria-pressed={isDark}
          >
            {isDark ? <Sun className="w-5 h-5 text-gold" /> : <Moon className="w-5 h-5 text-gray-600" />}
          </button>

          {isAuthenticated && (
            <>
              <Link to="/ai-chat" className="p-2.5 rounded-xl hover:bg-gray-100 transition-colors relative" title="المحادثة الذكية">
                <MessageSquare className="w-5 h-5 text-primary" />
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-gold text-white text-[10px] rounded-full flex items-center justify-center font-bold">AI</span>
              </Link>
              {isAdmin && (
                <div className="hidden items-center gap-1 sm:flex">
                  <Link to="/admin-orders" className="p-2.5 rounded-xl hover:bg-gray-100 transition-colors" title="إدارة الطلبات">
                    <ClipboardList className="w-5 h-5 text-gold" />
                  </Link>
                  <Link to="/control-tower" className="p-2.5 rounded-xl hover:bg-gray-100 transition-colors" title="الإدارة المركزية">
                    <Gauge className="w-5 h-5 text-gold" />
                  </Link>
                </div>
              )}

            </>
          )}

          <div className="relative" title="سلة المتجر">
          <Link to="/cart" aria-label="سلة المتجر" className="relative rounded-xl p-2.5 hover:bg-gray-100">
            <ShoppingCart className="h-5 w-5 text-gray-700" />
            {cartCount > 0 && <span className="absolute -top-1 -right-1 rounded-full bg-primary px-1.5 text-xs text-white">{cartCount}</span>}
          </Link>
          </div>

          {isAuthenticated ? (
            <>
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="p-2.5 rounded-xl hover:bg-gray-100 transition-colors relative"
              >
                <Bell className="w-5 h-5 text-gray-600" />
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full" />
              </button>
              <div className="relative">
                <button
                  onClick={() => setShowProfile(!showProfile)}
                  aria-label="قائمة الحساب"
                  className="flex shrink-0 items-center gap-2 rounded-xl p-1 hover:bg-gray-100 transition-colors"
                >
                  <img src={avatar} alt={displayName} className="w-9 h-9 shrink-0 rounded-full object-cover ring-2 ring-primary/20 bg-white" />
                  <span className="hidden min-[1520px]:block truncate max-w-[130px] text-sm font-medium text-gray-700">{displayName}</span>

                </button>

                {showProfile && (
                  <div className="absolute left-0 top-full mt-2 w-56 bg-white rounded-2xl shadow-xl border border-gray-100 py-2 z-50">
                    <div className="px-4 py-3 border-b border-gray-100">
                      <p className="font-semibold text-gray-900">{displayName}</p>
                      <p className="text-xs text-gray-500">{user?.email}</p>
                    </div>
                    <div className="grid gap-1 px-3 py-2 xl:hidden">
                      <Link to="/shop" search={{ page: 1 }} className="rounded-lg px-2 py-2 text-sm font-semibold text-gray-800">المتجر</Link>
                      <Link to="/medical-directory" className="rounded-lg px-2 py-2 text-sm font-semibold text-gray-800">الدليل الطبي</Link>
                      <Link to="/catalog" search={{ page: 1 }} className="rounded-lg px-2 py-2 text-sm font-semibold text-gray-800">الكتالوج</Link>
                    </div>
                    {isAdmin && (
                      <div className="grid gap-1 px-3 py-2 sm:hidden">
                        <Link to="/admin-orders" className="rounded-lg px-2 py-2 text-sm font-semibold text-gray-800">إدارة الطلبات</Link>
                        <Link to="/control-tower" className="rounded-lg px-2 py-2 text-sm font-semibold text-gray-800">الإدارة المركزية</Link>
                      </div>
                    )}
                    <button
                      onClick={handleSignOut}
                      className="w-full flex items-center gap-2 px-4 py-2.5 text-red-600 hover:bg-red-50 transition-colors text-right"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>تسجيل الخروج</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <SectionsMenu />
          )}
        </div>
      </div>
    </nav>
  )
}
