<template>
  <!-- 液态玻璃全局位移滤镜：feTurbulence 噪声经高斯模糊后驱动 feDisplacementMap，参数与 liquid-glass.pro 文档一致 -->
  <svg class="liquid-glass-filter-defs" width="0" height="0" aria-hidden="true" focusable="false">
    <defs>
      <filter id="glass-distortion" x="0%" y="0%" width="100%" height="100%">
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.008"
          numOctaves="2"
          seed="92"
          result="noise"
        />
        <feGaussianBlur in="noise" stdDeviation="2" result="blurred" />
        <feDisplacementMap
          in="SourceGraphic"
          in2="blurred"
          scale="77"
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    </defs>
  </svg>
</template>
