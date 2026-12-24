<script setup lang="ts">
/**
 * Says, on every page, that the docs are ahead of the version the install commands give. It
 * disappears when `release-state.ts` names the newest version in the changelog.
 */
import { withBase } from 'vitepress';
import { data } from '../data/release.data.ts';
</script>

<template>
  <p v-if="data" class="hc-release-notice" role="note">
    These docs describe the next release. The published version is {{ data.published }}; features it
    lacks are marked.
    <a :href="withBase(`/changelog${data.anchor}`)">What has changed since</a>
  </p>
</template>

<style>
.hc-release-notice {
  margin: 0 0 16px;
  padding: 8px 12px;
  border-left: 2px solid var(--hc-gold);
  color: var(--vp-c-text-2);
  font-size: 14px;
  line-height: 22px;
}
.VPHome .hc-release-notice {
  max-width: calc(var(--hc-catalog-width) - 48px);
  margin: 16px auto 0;
}
@media (max-width: 1280px) {
  .VPHome .hc-release-notice {
    margin-inline: 24px;
  }
}
.hc-release-notice a {
  color: var(--vp-c-brand-1);
  text-decoration: underline;
}
</style>
