# 隐私测试矩阵

先读 src/types.ts、src/core/config.ts、src/core/client.ts 和 src/adapters.ts。区分配置、用户授权和实际采集。用 tests/helpers.ts 的内存依赖和短占位值，模拟网络。测试覆盖的 SDK 行为不能单独证明法律合规。

## PIPL 同意与撤回

| 配置或动作 | 检查实际副作用 |
| --- | --- |
| `requireConsent=false` 为默认值 | 显式设 true 后，首次授权前零存储写入、无插件 setup、无远端配置请求、无上传。 |
| grantConsent() 和重载 | 同意持久化，插件仅挂一次。分开断言 hasConsent() 和 isEnabled()。 |
| `respectDnt=true`、`respectGpc=false` 为默认值 | 注入 isDnt 和 isGpc 分别测开关。显式尊重信号时，即使授权或再次 optIn 也应禁用采集。 |
| optOut()、重载与 optIn() | 验证 teardown、标识与队列清理、在途请求取消，重启后旧事件不可复活。 |

对照 tests/china-compliance.test.ts、privacy-hardening.test.ts、client.test.ts。插件 setup 返回 teardown，重复启停要检查事件监听器数量。涉及同页跨实例取消时，先在 fetch 替身中捕获 init.signal，再等信号可见。固定延时或在 flush 后同步读取都可能误判。

```ts
const sending = b.flush()
await vi.waitFor(() => expect(signal).toBeDefined())
expect(signal?.aborted).toBe(false)
a.optOut()
expect(signal?.aborted).toBe(true)
expect(await sending).toBe(false)
expect(b.queueSize).toBe(0)
expect(b.isEnabled()).toBe(false)
```

## 脱敏路径

- 接口响应体在 src/plugins/api-monitor/uploader.ts 递归处理。辅助函数 `maskSensitiveBody(raw, personal=true)` 默认开启个人信息屏蔽。api-monitor 需显式加入插件，实际调用默认 `apiBodyMaskEnabled=false`。凭据类字段始终屏蔽。远端配置也可能改变开关。
- 先用 true 和 false 分别测归一化键、嵌套对象与数组、普通近似键、原始输入和解析失败。再用插件测试核对调用参数与上传结果。示例值限用 v1、s1 等短占位符。
- URL 另走 redactSensitiveUrl，回放检查 maskAllInputs 与 maskTextSelector。beforeSend 默认出错丢弃，无法覆盖会话事件、回放块和接口响应体。
