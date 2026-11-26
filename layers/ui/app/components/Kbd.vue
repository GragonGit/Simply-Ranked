<template>
  <kbd class="ui-kbd"><slot /></kbd>
</template>

<style lang="sass" scoped>
.ui-kbd
  display: inline-flex
  align-items: center
  justify-content: center
  min-width: space(6)
  padding: 0 space(1)
  font-size: font-size(xs)
  font-weight: font-weight(semibold)
  line-height: line-height(normal)
  color: color(text-muted)
  background: color(surface-raised)
  border: border-width(thin) solid color(border-strong)
  border-bottom-width: border-width(thick)
  border-radius: radius(sm)
</style>
