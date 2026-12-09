<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
const props = withDefaults(defineProps<{ duration?: number; interval?: number; autoplay?: boolean }>(), { duration: 300, interval: 0, autoplay: true })
const track = ref<HTMLElement | null>(null)
let timer: number | undefined
function next(): void {
  const el = track.value
  if (!el) return
  const width = el.clientWidth || 1
  const index = Math.round(el.scrollLeft / width)
  const target = index + 1 >= (el.children.length || 1) ? 0 : index + 1
  el.scrollTo({ left: target * width, behavior: 'smooth' })
}
onMounted(() => {
  if (props.autoplay && props.interval > 0) timer = window.setInterval(next, props.interval)
})
onBeforeUnmount(() => { if (timer) window.clearInterval(timer) })
</script>

<template>
  <div class="m3-swiper">
    <div ref="track" class="m3-swiper__track"><slot /></div>
  </div>
</template>

