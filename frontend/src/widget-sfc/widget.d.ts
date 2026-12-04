/**
 * .widget 文件由 Vite widget-sfc 插件编译；默认导出 Lit 组件构造器。
 */
declare module '*.widget' {
  const WidgetComponent: CustomElementConstructor
  export default WidgetComponent
}
