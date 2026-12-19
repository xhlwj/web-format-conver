<script setup lang="ts">
import glassMapUrl from '../assets/glass-map.png?url'
</script>

<template>
  <!-- 真实玻璃折射：位移贴图 + 高斯模糊 + 饱和度增强 -->
  <svg class="glass-filter-defs" width="0" height="0" aria-hidden="true" focusable="false">
    <defs>
      <filter id="glass-refraction" x="-12%" y="-12%" width="124%" height="124%" color-interpolation-filters="sRGB">
        <feImage :href="glassMapUrl" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="displacement-map" />
        <feDisplacementMap in="SourceGraphic" in2="displacement-map" scale="34" xChannelSelector="R" yChannelSelector="G" result="refracted" />
        <feGaussianBlur in="refracted" stdDeviation="4" result="blurred" />
        <feColorMatrix in="blurred" type="saturate" values="1.3" />
      </filter>

      <filter id="glass-refraction-soft" x="-12%" y="-12%" width="124%" height="124%" color-interpolation-filters="sRGB">
        <feImage :href="glassMapUrl" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="displacement-map" />
        <feDisplacementMap in="SourceGraphic" in2="displacement-map" scale="24" xChannelSelector="R" yChannelSelector="G" result="refracted" />
        <feGaussianBlur in="refracted" stdDeviation="4.5" result="blurred" />
        <feColorMatrix in="blurred" type="saturate" values="1.25" />
      </filter>

      <filter id="glass-refraction-strong" x="-12%" y="-12%" width="124%" height="124%" color-interpolation-filters="sRGB">
        <feImage :href="glassMapUrl" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="displacement-map" />
        <feDisplacementMap in="SourceGraphic" in2="displacement-map" scale="46" xChannelSelector="R" yChannelSelector="G" result="refracted" />
        <feGaussianBlur in="refracted" stdDeviation="3.6" result="blurred" />
        <feColorMatrix in="blurred" type="saturate" values="1.38" />
      </filter>

      <filter id="glass-droplet" x="-20%" y="-30%" width="140%" height="160%" color-interpolation-filters="sRGB">
        <feImage :href="glassMapUrl" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="displacement-map" />
        <feDisplacementMap in="SourceGraphic" in2="displacement-map" scale="18" xChannelSelector="R" yChannelSelector="G" result="refracted" />
        <feGaussianBlur in="refracted" stdDeviation="1.1" result="blurred" />
        <feColorMatrix in="blurred" type="saturate" values="1.25" />
      </filter>
    </defs>
  </svg>
</template>

<style scoped src="../styles/components/GlassFilterDefs.css"></style>