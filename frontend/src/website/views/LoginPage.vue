<script setup>
import {ref} from "vue";
import { MessagePlugin } from '@/ui/feedback';

const loginModel = ref({
  "username": '',
  "password": ''
})

function login() {
  if (!loginModel.value.username || !loginModel.value.password) {
    MessagePlugin.warning('请输入用户名和密码');
    return;
  }
  console.debug("login")
  MessagePlugin.success('登录成功');
}
</script>

<template>
  <M3Layout>
    <M3Content>
      <M3Card class="mx-auto my-[100px] w-[300px]" :bordered="true" header-bordered>
        <template #header>
          <span class="font-semibold">登录</span>
        </template>
        <M3Form label-width="70px">
          <M3FormItem label="用户名" name="username">
            <M3Input v-model="loginModel.username" clearable placeholder="请输入用户名"></M3Input>
          </M3FormItem>
          <M3FormItem label="密码" name="password">
            <M3Input type="password" v-model="loginModel.password" clearable placeholder="请输入密码"></M3Input>
          </M3FormItem>
          <M3Button theme="primary" block @click="login">登录</M3Button>
        </M3Form>
      </M3Card>
    </M3Content>
  </M3Layout>
</template>

