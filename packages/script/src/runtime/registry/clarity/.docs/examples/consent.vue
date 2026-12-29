<script setup lang="ts">
const { consent } = useScriptClarity({
  id: 'YOUR_PROJECT_ID',
  defaultConsent: { ad_Storage: 'denied', analytics_Storage: 'denied' },
})

function acceptAnalytics() {
  consent.set({ ad_Storage: 'denied', analytics_Storage: 'granted' })
}
</script>
