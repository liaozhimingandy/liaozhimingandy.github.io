<template>
  <div class="flex items-center gap-3 px-3 border-b-2 border-red-500 bg-white">
    <div class="flex flex-1 items-center gap-2">
      <BrandMark size="20px" />
      <M3Input class="w-60" placeholder="Please input" disabled/>
    </div>

    <div class="flex-[2]">
      <M3Menu class="border-0" value="1" mode="horizontal">
        <M3MenuItem value="1">
          <M3Tooltip content="首页">
            <M3Button variant="text" size="large">
              <HomeIcon size="28px"/>
            </M3Button>
          </M3Tooltip>
        </M3MenuItem>
        <M3MenuItem value="2" disabled>朋友</M3MenuItem>
        <M3MenuItem value="3" disabled>其它</M3MenuItem>
      </M3Menu>
    </div>

    <div class="flex flex-1 items-center justify-end gap-2">
      <M3Tooltip content="更多">
        <M3Button shape="circle" size="large">
          <ViewModuleIcon size="24px"/>
        </M3Button>
      </M3Tooltip>
      <M3Tooltip content="账户">
        <M3Dropdown trigger="click" disabled :options="accountOptions" maxColumnWidth="140">
          <M3Button shape="circle" size="large" class="!bg-[#20B2AA] !text-white">test</M3Button>
        </M3Dropdown>
      </M3Tooltip>
    </div>
  </div>
</template>

<script setup>
import {HomeIcon, ViewModuleIcon} from '@/ui/icons' // 按需引入 Icon 图标
import BrandMark from '@/components/BrandMark.vue'

// 账户下拉菜单
const accountOptions = [
  {content: 'Action 1', value: 'action1'},
  {content: 'Action 2', value: 'action2'},
  {content: 'Action 3', value: 'action3'},
  {content: 'Action 4', value: 'action4'},
  {content: '退出', value: 'logout', divider: true}
];
</script>
