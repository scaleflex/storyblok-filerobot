<script setup lang="ts">
import { useFieldPlugin } from '@storyblok/field-plugin/vue3'
import { watch, onMounted, ref } from 'vue'
import { isPreviewMode } from './usePreviewState'
import { ensureValidHubAuth, getAuthConfig } from './useHubAuth'

const SFX_UPLOADER_JS = 'https://cdn.scaleflex.com/uploader/1.24.0/sfx-uploader.min.js'
const SFX_ASSET_PICKER_JS = 'https://cdn.scaleflex.com/asset-picker/1.21.10/asset-picker.min.js'
const SFX_IMAGE_CROP_JS = 'https://cdn.cloudimage.io/image-crop/3.3.0/image-crop.min.js';

interface SelectedFiles {
  (files: any[]): void
}

const props = defineProps<{
  selectedFiles: SelectedFiles
}>()

const plugin = useFieldPlugin({ enablePortalModal: true })
const pickerEl = ref<HTMLElement | null>(null)
let scriptsLoaded = false
let listenerAttached = false

const loadScript = (src: string): Promise<void> =>
  new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve()
      return
    }
    const s = document.createElement('script')
    s.src = src
    s.onload = () => resolve()
    s.onerror = () => reject(new Error(`Failed to load: ${src}`))
    document.head.appendChild(s)
  })

const convertForceFilters = (str: string) => {
  const today = new Date()
  const y = today.getFullYear()
  const m = String(today.getMonth() + 1).padStart(2, '0')
  const d = String(today.getDate()).padStart(2, '0')
  const replaced = str.replace(/\$CURRENT_DATE/g, `${y}-${m}-${d}`)
  try {
    return JSON.parse(replaced)
  } catch (e) {
    console.error('forceFilters: invalid JSON', e)
    return []
  }
}

const DEFAULT_PICKER_CONFIG = {
  multiSelect: true,
  showMetadata: true,
  rememberLastTab: true,
  rememberLastFolder: true,
  rememberLastView: true,
  folderCreation: true,
  humanReadableMetadata: true
}

const buildConfig = (options: any, storyLang?: string) => {
  const { token, secTemplate, rootDir, limitType, forceFilters, assetPickerConfig, uploaderConfig, useUserMarketAsFilter, useAuth } = options
  let extraConfig: Record<string, any> = {}
  if (assetPickerConfig && assetPickerConfig.trim() !== '') {
    try {
      extraConfig = JSON.parse(assetPickerConfig);
    } catch (e) {
      console.error('assetPickerConfig: invalid JSON', e);
    }
  }

  let extraUploaderConfig: Record<string, any> = {}
  if (uploaderConfig && uploaderConfig.trim() !== '') {
    try {
      extraUploaderConfig = JSON.parse(uploaderConfig);
    } catch (e) {
      console.error('uploaderConfig: invalid JSON', e);
    }
  }

  const pickerConfig: Record<string, any> = {
    auth: useAuth === 'true' ? getAuthConfig() : {
      mode: 'securityTemplate',
      securityTemplateKey: secTemplate,
      projectToken: token,
    },
    uploader: {
      metadataConfig: {
        enforceRequiredBeforeUpload: 'auto',
      },
    },
    rootFolderPath: rootDir ?? '/',
    displayMode: 'inline',
    ...DEFAULT_PICKER_CONFIG,
    ...extraConfig,
  }

  // "uploader": null (in assetPickerConfig or uploaderConfig) removes the uploader entirely
  if (pickerConfig.uploader === null || extraUploaderConfig === null) {
    delete pickerConfig.uploader
  } else {
    // uploaderConfig is dedicated to the uploader, so it wins over anything set via assetPickerConfig
    pickerConfig.uploader = {
      ...pickerConfig.uploader,
      ...extraUploaderConfig,
    }
  }

  // Seed from any forcedFilters already set via assetPickerConfig so it isn't clobbered below
  const forcedFilters: Record<string, any> = { ...(pickerConfig.forcedFilters ?? {}) }

  if (limitType && limitType.trim() !== '') {
    const values = limitType
      .split(',')
      .map((s: string) => s.trim())
      .filter(Boolean)
    if (values.length > 0) {
      forcedFilters.type = { type: 'string', values }
    }
  }

  if (forceFilters && forceFilters.trim() !== '') {
    const parsed = convertForceFilters(forceFilters)
    if (parsed.length > 0) {
      forcedFilters.metadata = parsed
    }
  }

  if (useUserMarketAsFilter && useUserMarketAsFilter.trim() !== '' && storyLang) {
    const marketValue = storyLang === 'default' ? 'en' : storyLang
    forcedFilters[useUserMarketAsFilter] = { values: [marketValue] }
  }

  if (Object.keys(forcedFilters).length > 0) {
    pickerConfig.forcedFilters = forcedFilters
  }
  
  return pickerConfig
}

const initPicker = async (options: any, storyLang?: string) => {
  // Hub session must be validated before buildConfig, which reads it via getAuthConfig()
  if (options.useAuth === 'true') {
    await ensureValidHubAuth()
  }

  const config = buildConfig(options, storyLang)

  if (!scriptsLoaded) {
    await loadScript(SFX_UPLOADER_JS)
    await loadScript(SFX_ASSET_PICKER_JS)
    scriptsLoaded = true
  }

  // Image crop library is only needed when the user enables "crop" in assetPickerConfig
  if (config.crop === true) {
    config.transformations = true
    await loadScript(SFX_IMAGE_CROP_JS)
  }

  const el = pickerEl.value as any
  if (!el) return

  el.config = config

  if (!listenerAttached) {
    el.addEventListener('ap-select', (e: CustomEvent) => {
      // console.log('[storyblok-filerobot] storyId:', plugin.data?.storyId)
      const assets = (e.detail?.assets ?? []).map((asset: any) => {
        // console.log(asset);
        const variantUrl = asset.selectedVariant?.url
        const variantCdn = typeof variantUrl === 'string' ? variantUrl : variantUrl?.cdn

        return {
          ...asset,
          url: {
            ...asset.url,
            cdn: variantCdn
              ?? asset.transformation?.url?.cdn
              ?? asset.transformation?.url?.permalink_cdn
              ?? asset.url?.cdn,
          },
        }
      })
      props.selectedFiles(assets)
    })
    listenerAttached = true
  }
}

// Watch only the "picker should be visible" condition, not the whole plugin.data object:
// plugin.data is replaced on every state message (height, content…), and re-running
// initPicker each time refetches the Hub session and resets the picker in a loop.
watch(
  () => plugin.type === 'loaded' && !!plugin.data?.isModalOpen && !isPreviewMode.value,
  (shouldShow) => {
    if (shouldShow && plugin.type === 'loaded') {
      initPicker(plugin.data.options, plugin.data.storyLang)
    }
  },
  { immediate: true }
)
</script>

<template>
  <div v-show="!isPreviewMode" class="sfx-picker-wrapper">
    <sfx-asset-picker ref="pickerEl" />
  </div>
</template>

<style scoped>
sfx-asset-picker {
  height: calc(100vh - 60px);
}
</style>
