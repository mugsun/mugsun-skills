# 运行契约

## ResultCode 与翻译

改动返回码时同时编辑 `mugsun-starter-i18n/src/main/resources/i18n/mugsun-core_en.properties`。键逐字等于 ResultCode.getMsg()。第一个等号分隔键值，空格和标点也参与匹配。

Round 1 负例漏掉 REQUEST_IN_PROGRESS，BuiltInTranslationsTest.everyResultCodeTranslated 在第 26 行报缺键，120 个测试中 1 个失败。补齐下列对应关系后 120 个通过。正常开发一次提交两处改动，避免重复造错。

```java
REQUEST_IN_PROGRESS(409, "相同请求正在处理中"),
```

```properties
相同请求正在处理中=An identical request is already in progress
```

onlyEnglish 还检查内置语言、中文键和非空无汉字译文。另行检查直接抛出的 ServiceException，枚举测试无法发现这类遗漏。

## Jackson 与依赖

父 POM 和发布 BOM 都优先导入 com.fasterxml.jackson 和 tools.jackson 的两代 BOM，保持先声明优先。业务使用 tools.jackson.databind.json.JsonMapper。保留 Jackson3ContractCustomizer 的属性顺序与视图行为、SafeNumberModule 的大数契约及 SerializationPipelineVerifier 对主管线和零 Jackson 2 映射器 Bean 的校验。

Enforcer 传递检查 spring-boot-jackson2、spring-boot-jackson2-test、spring-boot-starter-jackson2、bcprov-jdk15on 和 bcpkix-jdk15on。用 dependency:tree 定位违规路径。中间件仍可使用 Jackson 2 类库。BOM 版本变更需安全审查。

## 隔离与时序

- 锁模块先检查类再调用 RedisLockClientFactory，显式选 Redis 时缺资源应报错。i18n 仅在带 SERVLET 与按名称判类条件的嵌套配置及 web 包引用 MVC，外层方法签名不暴露可选类型。
- 普通自动配置走 imports。web 在 META-INF/spring.factories 用 org.springframework.boot.EnvironmentPostProcessor 注册 Jackson3PreferenceEnvironmentPostProcessor，在 LOWEST_PRECEDENCE 把首选映射器 jackson 合并进默认属性，保留显式配置。
- DistributedLockAspect.ORDER 为 HIGHEST_PRECEDENCE + 50。LocaleContextFilter 为 +5，先于 RequestContextFilter（-105），延迟取 localeResolver 并包装 request.getLocale()。切面与过滤器各自验证顺序和清理。
