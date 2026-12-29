import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Eye, Trash2, Power, ShoppingBag, Paintbrush, Check, Heart } from 'lucide-react'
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
import { Page, PageHeader, EmptyState } from '@/components/admin/page'
import { SidePanel } from '@/components/admin/panel'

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

  return (
    <Page>
      <PageHeader
        title="Wishlists"
        description="Manage and moderate user wishlists"
      />

      <div className="mt-6">
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: 'Total Wishlists', value: stats.totalWishlists },
            { label: 'Active', value: stats.activeWishlists },
            { label: 'Total Items', value: stats.totalItems },
            { label: 'Fulfilled', value: stats.fulfilledItems },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-border bg-card p-4"
            >
              <p className="text-caption text-muted-foreground">{stat.label}</p>
              <p className="mt-1 text-title-lg">{stat.value}</p>
            </div>
          ))}
        </div>

        {wishlists.length === 0 ? (
          <EmptyState icon={Heart} title="No wishlists yet" />
        ) : (
          <div className="relative overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full text-body">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left">
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">
                    User
                  </th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">
                    Title
                  </th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">
                    Items
                  </th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">
                    Status
                  </th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">
                    Created
                  </th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground" />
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
                      <p className="text-caption text-muted-foreground">
                        {wl.userEmail}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {wl.title || '—'}
                    </td>
                    <td className="px-4 py-3">{wl.itemCount}</td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={wl.isActive ? 'success' : 'count'}
                        className="text-micro"
                      >
                        {wl.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {wl.createdAt
                        ? new Date(wl.createdAt).toLocaleDateString('en-US')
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

      <SidePanel
        open={selectedWishlist !== null}
        onClose={() => setSelectedWishlist(null)}
        closeOnOutsideClick
        title={selectedWishlist?.title || 'Untitled wishlist'}
        description={selectedWishlist && `${selectedWishlist.userName} (${selectedWishlist.userEmail}) · ${selectedWishlist.items.length} items`}
        footer={
          selectedWishlist?.isActive && (
            <Button variant="destructive" onClick={() => setDeactivateId(selectedWishlist.id)}>
              <Power />
              Deactivate
            </Button>
          )
        }
      >
        {selectedWishlist && (
          <>
          {selectedWishlist.items.length === 0 ? (
            <p className="text-body text-muted-foreground">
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
                      <p className="truncate text-body font-medium">
                        {item.name ?? 'Unnamed item'}
                      </p>
                      <Badge variant="outline" className="text-micro">
                        {item.itemType}
                      </Badge>
                      {item.isFulfilled && (
                        <Badge
                          variant="secondary"
                          className="text-micro text-success-strong"
                        >
                          <Check className="mr-0.5 size-2.5" />
                          Fulfilled
                        </Badge>
                      )}
                    </div>
                    {item.description && (
                      <p className="mt-0.5 truncate text-caption text-muted-foreground">
                        {item.description}
                      </p>
                    )}
                    {item.price != null && (
                      <p className="mt-0.5 text-caption font-medium">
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
          </>
        )}
      </SidePanel>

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
    </Page>
  )
}
