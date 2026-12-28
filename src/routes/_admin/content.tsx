import { createFileRoute } from '@tanstack/react-router'
import {
  getAdminContentData,
  getDefaultDesignConfig,
  getSuccessHeadings,
  getThemePresets,
} from '@/lib/admin-content.functions'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CountBadge } from '@/components/admin/count-badge'
import { AssetSection } from '@/components/admin/content/asset-section'
import { NodSwatchesSection } from '@/components/admin/content/nod-swatches-section'
import { FontsSection } from '@/components/admin/content/fonts-section'
import { SuccessHeadingsSection } from '@/components/admin/content/success-headings-section'
import { DefaultDesignSection } from '@/components/admin/content/default-design-section'
import { ThemePresetsSection } from '@/components/admin/content/theme-presets-section'
import { GroupCoverSection } from '@/components/admin/content/group-cover-section'
import { requirePageRole } from '@/lib/page-role'

export const Route = createFileRoute('/_admin/content')({
  beforeLoad: ({ context }) => requirePageRole(context.user.adminRole, 'admin'),
  loader: async () => {
    const [contentData, headings, defaultDesign, themePresets] = await Promise.all([
      getAdminContentData(),
      getSuccessHeadings(),
      getDefaultDesignConfig(),
      getThemePresets(),
    ])
    return { ...contentData, successHeadings: headings, defaultDesign, themePresets }
  },
  component: ContentPage,
})

function ContentPage() {
  const { assets, coverDesigns, swatches, fonts, successHeadings, defaultDesign, themePresets } = Route.useLoaderData()

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-border px-8 py-5">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Content & Customization
        </h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Manage backgrounds, nod designs, fonts, and messages
        </p>
      </div>

      <div className="flex-1 px-8 py-6">
        <Tabs defaultValue="backgrounds">
          <TabsList className="mb-6">
            <TabsTrigger value="backgrounds">
              Backgrounds
              <CountBadge count={assets.length} />
            </TabsTrigger>
            <TabsTrigger value="covers">
              Group covers
              <CountBadge count={coverDesigns.length} />
            </TabsTrigger>
            <TabsTrigger value="nods">
              Nods
              <CountBadge count={swatches.length} />
            </TabsTrigger>
            <TabsTrigger value="fonts">
              Fonts
              <CountBadge count={fonts.length} />
            </TabsTrigger>
            <TabsTrigger value="messages">
              Messages
            </TabsTrigger>
            <TabsTrigger value="defaults">
              Defaults
            </TabsTrigger>
          </TabsList>

          <TabsContent value="backgrounds">
            <AssetSection
              items={assets}
              allowedTypes={['solid_color', 'texture', 'abstract', 'softwash']}
              defaultType="abstract"
              emptyLabel="No backgrounds yet"
            />
          </TabsContent>

          <TabsContent value="covers">
            <GroupCoverSection items={coverDesigns} />
          </TabsContent>

          <TabsContent value="nods">
            <NodSwatchesSection items={swatches} />
          </TabsContent>

          <TabsContent value="fonts">
            <FontsSection items={fonts} />
          </TabsContent>

          <TabsContent value="messages">
            <SuccessHeadingsSection initialHeadings={successHeadings} />
          </TabsContent>

          <TabsContent value="defaults" className="space-y-10">
            <ThemePresetsSection presets={themePresets} assets={assets} swatches={swatches} fonts={fonts} />
            <DefaultDesignSection
              assets={assets}
              swatches={swatches}
              fonts={fonts}
              initialConfig={defaultDesign}
            />
          </TabsContent>

        </Tabs>
      </div>
    </div>
  )
}
