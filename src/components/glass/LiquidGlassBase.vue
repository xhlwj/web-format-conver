<script setup lang="ts">
import { computed, useId } from 'vue'

type LiquidGlassTag = 'div' | 'button' | 'a' | 'span' | 'p' | 'section' | 'header'

const props = defineProps<{
  /** 渲染的标签类型，默认 div */
  elementType?: LiquidGlassTag
  href?: string
  target?: string
  rel?: string
  download?: string | boolean
  width?: number | string
  height?: number | string
  borderRadius?: number | string
  innerShadowColor?: string
  innerShadowBlur?: number
  innerShadowSpread?: number
  glassTintColor?: string
  glassTintOpacity?: number
  frostBlurRadius?: number
  noiseFrequency?: number
  noiseStrength?: number
}>()

const DEFAULT_NOISE_FREQUENCY = 0.008
const DEFAULT_NOISE_STRENGTH = 77

const uid = useId()
const customFilterId = `liquid-glass-distortion-${uid}`

const tag = computed(() => props.elementType ?? 'div')
const useCustomNoise = computed(
  () => props.noiseFrequency !== undefined || props.noiseStrength !== undefined,
)

function toCssSize(value: number | string | undefined): string | undefined {
  if (value === undefined) return undefined
  return typeof value === 'number' ? `${value}px` : value
}

function hexToRgb(color: string): string {
  const hex = color.trim().replace(/^#/, '')
  const normalized = hex.length === 3
    ? hex.split('').map((char) => char + char).join('')
    : hex
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return '255, 255, 255'
  const r = parseInt(normalized.slice(0, 2), 16)
  const g = parseInt(normalized.slice(2, 4), 16)
  const b = parseInt(normalized.slice(4, 6), 16)
  return `${r}, ${g}, ${b}`
}

const rootStyle = computed<Record<string, string>>(() => {
  const style: Record<string, string> = {}

  const width = toCssSize(props.width)
  if (width !== undefined) style['--liquid-width'] = width
  const height = toCssSize(props.height)
  if (height !== undefined) style['--liquid-height'] = height
  const radius = toCssSize(props.borderRadius)
  if (radius !== undefined) style['--liquid-border-radius'] = radius

  if (props.innerShadowColor !== undefined) style['--inner-shadow-color'] = props.innerShadowColor
  if (props.innerShadowBlur !== undefined) style['--inner-shadow-blur'] = `${props.innerShadowBlur}px`
  if (props.innerShadowSpread !== undefined) style['--inner-shadow-spread'] = `${props.innerShadowSpread}px`
  if (props.glassTintColor !== undefined) style['--glass-tint-color'] = hexToRgb(props.glassTintColor)
  if (props.glassTintOpacity !== undefined) style['--glass-tint-opacity'] = String(props.glassTintOpacity / 100)
  if (props.frostBlurRadius !== undefined) style['--frost-blur-radius'] = `${props.frostBlurRadius}px`

  if (useCustomNoise.value) {
    style['--liquid-distortion'] = `url(#${customFilterId})`
  }

  return style
})
</script>

<template>
  <component
    :is="tag"
    class="liquid-glass"
    :style="rootStyle"
    :href="tag === 'a' ? (href ?? '#') : undefined"
    :target="tag === 'a' ? (target ?? '_self') : undefined"
    :rel="tag === 'a' ? (rel ?? '') : undefined"
    :download="tag === 'a' ? (download ?? false) : undefined"
  >
    <slot />
    <svg
      v-if="useCustomNoise"
      class="liquid-glass__defs"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <filter :id="customFilterId" x="0%" y="0%" width="100%" height="100%">
          <feTurbulence
            type="fractalNoise"
            :baseFrequency="noiseFrequency ?? DEFAULT_NOISE_FREQUENCY"
            numOctaves="2"
            seed="92"
            result="noise"
          />
          <feGaussianBlur in="noise" stdDeviation="2" result="blurred" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="blurred"
            :scale="noiseStrength ?? DEFAULT_NOISE_STRENGTH"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  </component>
</template>