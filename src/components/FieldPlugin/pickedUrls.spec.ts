import { describe, expect, test } from 'vitest'
import {
  getPickedCdn,
  getPickedPermalink,
  withCdnQueryOnPermalink,
} from './pickedUrls'

const HOST = 'https://xa68e4wi9l.filerobot.com'
const FILE_CDN = `${HOST}/1707749162.avif?vh=4f82a3`
const PERMALINK = `${HOST}/1fiXnAhXvg2pXS8rFXp8n7Eo2_sNTFiMGJjNDZlYzVlZWQ5/1707749162.avif`
const CROP_PRESET_PNG =
  'tl_px=30%2C0&br_px=704%2C1196&p=RC-group&force_format=png'

// The ticket's pick as asset-picker 1.23.0 hands it over in `ap-select`.
const variantPick = {
  url: { cdn: FILE_CDN, cdn_permalink: PERMALINK },
  selectedVariant: {
    name: 'RC-group',
    url: `${HOST}/1707749162.avif?vh=4f82a3&${CROP_PRESET_PNG}`,
    cdn_permalink: `${PERMALINK}?${CROP_PRESET_PNG}`,
  },
}

const pickedUrl = (asset: any) => ({
  ...asset.url,
  cdn: getPickedCdn(asset),
  cdn_permalink: getPickedPermalink(asset) ?? asset.url?.cdn_permalink,
})

const storedUrl = (asset: any) =>
  withCdnQueryOnPermalink(pickedUrl(asset), getPickedPermalink(asset))

describe('a picked variant', () => {
  test('stores the picker links, the permalink exactly as the picker built it', () => {
    expect(storedUrl(variantPick)).toEqual({
      cdn: variantPick.selectedVariant.url,
      cdn_permalink: `${PERMALINK}?${CROP_PRESET_PNG}`,
    })
  })
})

describe('a picked transformation without a variant', () => {
  test('stores the transformation permalink as the picker built it', () => {
    const asset = {
      url: { cdn: FILE_CDN, cdn_permalink: PERMALINK },
      transformation: {
        url: {
          cdn: `${FILE_CDN}&w=300&force_format=webp`,
          cdn_permalink: `${PERMALINK}?w=300&force_format=webp`,
        },
      },
    }

    expect(storedUrl(asset).cdn_permalink).toBe(
      `${PERMALINK}?w=300&force_format=webp`,
    )
  })
})

describe('a project with permalinks off', () => {
  test('stores the variant link and no permalink', () => {
    const asset = {
      url: { cdn: FILE_CDN },
      selectedVariant: {
        name: 'RC-group',
        url: variantPick.selectedVariant.url,
      },
    }

    expect(storedUrl(asset)).toEqual({ cdn: variantPick.selectedVariant.url })
  })
})

describe('refreshing a saved file (the API returns plain links)', () => {
  test('carries the saved query of cdn over to the permalink, as before', () => {
    const refreshed = {
      cdn: `${HOST}/1707749162.avif?${CROP_PRESET_PNG}`,
      cdn_permalink: PERMALINK,
    }

    expect(withCdnQueryOnPermalink(refreshed)).toEqual({
      ...refreshed,
      cdn_permalink: `${PERMALINK}?${CROP_PRESET_PNG}`,
    })
  })

  test('leaves the permalink alone when cdn has no query', () => {
    const plain = { cdn: `${HOST}/1707749162.avif`, cdn_permalink: PERMALINK }

    expect(withCdnQueryOnPermalink(plain)).toEqual(plain)
  })
})
