export const getPickedCdn = (asset: any): string | undefined => {
  const variantUrl = asset?.selectedVariant?.url
  const variantCdn =
    typeof variantUrl === 'string' ? variantUrl : variantUrl?.cdn

  return (
    variantCdn ??
    asset?.transformation?.url?.cdn ??
    asset?.transformation?.url?.permalink_cdn ??
    asset?.url?.cdn
  )
}

/** The asset picker's own `cdn_permalink` for a picked variant or transformation (absent when permalinks are off). */
export const getPickedPermalink = (asset: any): string | undefined =>
  asset?.selectedVariant?.cdn_permalink ??
  asset?.transformation?.url?.cdn_permalink

/**
 * Carries the transformation params of `cdn` (crop, size, force_format...) over to `cdn_permalink`.
 * A permalink the picker built already has them: appending them again would repeat every param.
 */
export const withCdnQueryOnPermalink = (
  url: Record<string, any>,
  pickedPermalink?: string,
): Record<string, any> => {
  const { cdn, cdn_permalink } = url
  const query = typeof cdn === 'string' ? cdn.split('?')[1] : ''
  if (pickedPermalink || typeof cdn_permalink !== 'string' || !query) return url

  return {
    ...url,
    cdn_permalink:
      cdn_permalink + (cdn_permalink.includes('?') ? '&' : '?') + query,
  }
}
