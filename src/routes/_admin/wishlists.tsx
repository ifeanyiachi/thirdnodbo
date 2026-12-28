import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  Eye,
  Trash2,
  Power,
  ArrowLeft,
  ShoppingBag,
  Paintbrush,
  Check,
} from 'lucide-react'
import {
  getAdminWishlists,
  getAdminWishlistDetails,
  getWishlistStats,
  removeWishlistItem,
  deactivateWishlist,
} from '@/lib/admin-wishlist.functions'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { toast } from '@/components/ui/sonner'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_admin/wishlists')({
  loader: async () => {
    const [wishlists, stats] = await Promise.all([
      getAdminWishlists(),
      getWishlistStats(),
    ])
    return { wishlists, stats }
  },
  component: WishlistsPage,
})

type WishlistDetail = Awaited<ReturnType<typeof getAdminWishlistDetails>>

function WishlistsPage() {
  const { wishlists, stats } = Route.useLoaderData()
  const router = useRouter()
  const [selectedWishlist, setSelectedWishlist] =
    useState<WishlistDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [removeItemId, setRemoveItemId] = useState<string | null>(null)
  const [deactivateId, setDeactivateId] = useState<string | null>(null)
  const [actionLoading, setActionLoading] = useState(false)

  async function viewWishlist(wishlistId: string) {
    setDetailLoading(true)
    try {
      const detail = await getAdminWishlistDetails({ data: { wishlistId } })
      setSelectedWishlist(detail)
    } catch {
      toast.error('Failed to load wishlist details')
    } finally {
      setDetailLoading(false)
    }
  }

  async function handleRemoveItem() {
    if (!removeItemId) return
    setActionLoading(true)
    try {
      await removeWishlistItem({ data: { itemId: removeItemId } })
      toast.success('Item removed')
      setRemoveItemId(null)
      if (selectedWishlist) {
        setSelectedWishlist({
          ...selectedWishlist,
          items: selectedWishlist.items.filter((i) => i.id !== removeItemId),
        })
      }
      router.invalidate()
    } catch {
      toast.error('Failed to remove item')
    } finally {
      setActionLoading(false)
    }
  }

  async function handleDeactivate() {
    if (!deactivateId) return
    setActionLoading(true)
    try {
      await deactivateWishlist({ data: { wishlistId: deactivateId } })
      toast.success('Wishlist deactivated')
      setDeactivateId(null)
      if (selectedWishlist?.id === deactivateId) {
        setSelectedWishlist({ ...selectedWishlist, isActive: false })
      }
      router.invalidate()
    } catch {
      toast.error('Failed to deactivate wishlist')
    } finally {
      setActionLoading(false)
    }
  }

  if (selectedWishlist) {
    return (
      <div className="flex flex-1 flex-col overflow-y-auto">
        <div className="shrink-0 border-b border-border px-8 py-5">
          <button
            onClick={() => setSelectedWishlist(null)}
            className="mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="size-3.5" />
            Back to wishlists
          </button>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                {selectedWishlist.title || 'Untitled Wishlist'}
              </h1>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {selectedWishlist.userName} ({selectedWishlist.userEmail}) —{' '}
                {selectedWishlist.items.length} items
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={selectedWishlist.isActive ? 'default' : 'secondary'}>
                {selectedWishlist.isActive ? 'Active' : 'Inactive'}
              </Badge>
              {selectedWishlist.isActive && (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setDeactivateId(selectedWishlist.id)}
                >
                  <Power className="mr-1.5 size-3.5" />
                  Deactivate
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="flex-1 px-8 py-6">
          {selectedWishlist.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              This wishlist has no items.
            </p>
          ) : (
            <div className="space-y-3">
              {selectedWishlist.items.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    'flex items-center gap-4 rounded-lg border border-border p-4',
                    item.isFulfilled && 'opacity-60',
                  )}
                >
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.name ?? ''}
                      className="size-14 rounded-md object-cover"
                    />
                  ) : (
                    <div className="flex size-14 items-center justify-center rounded-md bg-muted">
                      {item.itemType === 'store' ? (
                        <ShoppingBag className="size-5 text-muted-foreground" />
                      ) : (
                        <Paintbrush className="size-5 text-muted-foreground" />
                      )}
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium">
                        {item.name ?? 'Unnamed item'}
                      </p>
                      <Badge variant="outline" className="text-[10px]">
                        {item.itemType}
                      </Badge>
                      {item.isFulfilled && (
                        <Badge
                          variant="secondary"
                          className="text-[10px] text-green-700"
                        >
                          <Check className="mr-0.5 size-2.5" />
                          Fulfilled
                        </Badge>
                      )}
                    </div>
                    {item.description && (
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {item.description}
                      </p>
                    )}
                    {item.price != null && (
                      <p className="mt-0.5 text-xs font-medium">
                        {item.currencyCode}{' '}
                        {Number(item.price).toLocaleString()}
                      </p>
                    )}
                  </div>

                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setRemoveItemId(item.id)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        <Dialog
          open={!!removeItemId}
          onOpenChange={(o) => !o && setRemoveItemId(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Remove Item</DialogTitle>
              <DialogDescription>
                This will permanently remove this item from the user's wishlist.
                This action is logged in the audit trail.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setRemoveItemId(null)}
                disabled={actionLoading}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleRemoveItem}
                disabled={actionLoading}
              >
                {actionLoading ? 'Removing...' : 'Remove Item'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog
          open={!!deactivateId}
          onOpenChange={(o) => !o && setDeactivateId(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Deactivate Wishlist</DialogTitle>
              <DialogDescription>
                This will hide the wishlist from the user's public profile. The
                user can reactivate it themselves. This action is logged in the
                audit trail.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setDeactivateId(null)}
                disabled={actionLoading}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleDeactivate}
                disabled={actionLoading}
              >
                {actionLoading ? 'Deactivating...' : 'Deactivate'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-border px-8 py-5">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Wishlists
        </h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Manage and moderate user wishlists
        </p>
      </div>

      <div className="flex-1 px-8 py-6">
        <div className="mb-6 grid grid-cols-4 gap-4">
          {[
            { label: 'Total Wishlists', value: stats.totalWishlists },
            { label: 'Active', value: stats.activeWishlists },
            { label: 'Total Items', value: stats.totalItems },
            { label: 'Fulfilled', value: stats.fulfilledItems },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border border-border p-4"
            >
              <p className="text-xs text-muted-foreground">{stat.label}</p>
              <p className="mt-1 text-2xl font-semibold">{stat.value}</p>
            </div>
          ))}
        </div>

        {wishlists.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No wishlists have been created yet.
          </p>
        ) : (
          <div className="rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="px-4 py-3 font-medium text-muted-foreground">
                    User
                  </th>
                  <th className="px-4 py-3 font-medium text-muted-foreground">
                    Title
                  </th>
                  <th className="px-4 py-3 font-medium text-muted-foreground">
                    Items
                  </th>
                  <th className="px-4 py-3 font-medium text-muted-foreground">
                    Status
                  </th>
                  <th className="px-4 py-3 font-medium text-muted-foreground">
                    Created
                  </th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {wishlists.map((wl) => (
                  <tr
                    key={wl.id}
                    className="border-b border-border last:border-0"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium">{wl.userName}</p>
                      <p className="text-xs text-muted-foreground">
                        {wl.userEmail}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {wl.title || '—'}
                    </td>
                    <td className="px-4 py-3">{wl.itemCount}</td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={wl.isActive ? 'default' : 'secondary'}
                        className="text-[10px]"
                      >
                        {wl.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {wl.createdAt
                        ? new Date(wl.createdAt).toLocaleDateString()
                        : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => viewWishlist(wl.id)}
                        disabled={detailLoading}
                      >
                        <Eye className="mr-1.5 size-3.5" />
                        View
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
