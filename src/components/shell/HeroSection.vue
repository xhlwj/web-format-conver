<script setup lang="ts">
import { Icon } from '@iconify/vue'
import LiquidGlassContainer from '../glass/LiquidGlassContainer.vue'

const props = withDefaults(defineProps<{
  /** 标题下方的提示文案（为空则不显示提示条） */
  notice?: string
  /** 处理中的追加提醒 */
  processingHint?: string
  showProcessingHint?: boolean
}>(), {
  notice: '',
  processingHint: '处理期间请勿刷新页面。',
  showProcessingHint: false,
})

const HERO_EYEBROW = '隐私优先的浏览器工具'
const HERO_TITLE_LINE_1 = '开源的文件格式'
const HERO_TITLE_LINE_2 = '转换工具'
const HERO_TITLE_FULL = `${HERO_TITLE_LINE_1}${HERO_TITLE_LINE_2}`
const HERO_DESC_LEAD = '无需上传，无需注册。图片、PDF、办公文档与音频处理直接在你的本地浏览器中完成，'
const HERO_DESC_TAIL = '简单、安全，也足够高效。'

const line1Chars = Array.from(HERO_TITLE_LINE_1)
const line2Chars = Array.from(HERO_TITLE_LINE_2)
</script>

<template>
  <section class="hero-section">
    <div class="hero-copy">
      <div class="eyebrow">
        <Icon icon="lucide:shield-check" width="16" aria-hidden="true" />
        <span>{{ HERO_EYEBROW }}</span>
      </div>
      <h1 :aria-label="HERO_TITLE_FULL">
        <span class="hero-title-line" :style="{ '--line-chars': line1Chars.length }" aria-hidden="true">
          <span
            v-for="(char, index) in line1Chars"
            :key="`l1-${index}`"
            class="hero-char"
            :style="{ '--char-index': index }"
          >{{ char }}</span>
        </span>
        <span class="hero-title-line" :style="{ '--line-chars': line2Chars.length }" aria-hidden="true">
          <span
            v-for="(char, index) in line2Chars"
            :key="`l2-${index}`"
            class="hero-char"
            :style="{ '--char-index': index }"
          >{{ char }}</span>
        </span>
      </h1>
      <p class="hero-desc">
        {{ HERO_DESC_LEAD }}<br class="desktop-break" />{{ HERO_DESC_TAIL }}
      </p>
      <Transition name="tip-fade">
        <LiquidGlassContainer v-if="props.notice" class="hero-tip" role="note">
          <Icon icon="lucide:info" width="15" aria-hidden="true" />
          <span>
            <strong>提示：</strong>{{ props.notice }}
            <em v-if="props.showProcessingHint">{{ props.processingHint }}</em>
          </span>
        </LiquidGlassContainer>
      </Transition>
    </div>
    <div class="hero-assurance" aria-label="产品特点">
      <LiquidGlassContainer class="glass-chip">
        <Icon icon="lucide:lock-keyhole" /><span><strong>隐私安全</strong><small>无服务器，文件不上传</small></span>
      </LiquidGlassContainer>
      <LiquidGlassContainer class="glass-chip">
        <Icon icon="lucide:layers-3" /><span><strong>批量处理</strong><small>串行队列更稳定</small></span>
      </LiquidGlassContainer>
    </div>
  </section>
</template>
