<template>
  <!-- 环境光场景：为玻璃提供真实可折射的背景（保持静止，避免大面积 backdrop-filter 重算） -->
  <div class="ambient-scene" aria-hidden="true">
    <span class="ambient-orb ambient-orb--1" />
    <span class="ambient-orb ambient-orb--2" />
    <span class="ambient-orb ambient-orb--3" />
    <span class="ambient-orb ambient-orb--4" />
    <span class="ambient-orb ambient-orb--5" />
    <span class="ambient-orb ambient-orb--6" />
    <span class="ambient-ring ambient-ring--1" />
    <span class="ambient-ring ambient-ring--2" />
    <span class="ambient-ring ambient-ring--3" />
    <span class="ambient-beam ambient-beam--1" />
    <span class="ambient-beam ambient-beam--2" />
    <span class="ambient-beam ambient-beam--3" />
    <span class="ambient-grain" />
  </div>
</template>

<style scoped src="../styles/components/AppAmbientBackground.css"></style>