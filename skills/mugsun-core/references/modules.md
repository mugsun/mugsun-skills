# 模块实现与排错

## 2000★ 依赖分界

优先使用平台已有能力。声明式 HTTP 客户端选 Spring 7 的 `@HttpExchange`，不因 OpenFeign 星数高就引入它。

先查 JDK、现有模块与 BOM 是否已经解决问题。用失败用例说明剩余契约缺口。按项目选型规则记录候选库、核对日期、星数、许可证、维护状况和传递依赖，未知星数不要猜。

| 已核实的候选 | 处理 |
| --- | --- |
| 成熟且 ≥10,000 stars | 通过 mugsun-bom 管版本，在对应 Starter 引入。只为验证过的契约缺口加薄适配，保留上游 API。 |
| <2,000 stars 且单一职责、实现 <150 LOC | 在 mugsun-core-tool 内用 JDK 自行实现最小行为，避免新增传递依赖。用 JUnit 5 测边界，适合性质测试时用 jqwik，测试库仅 test。 |
| 其余情况，包括 2,000–9,999 stars、较大实现或证据不足 | 比较替代方案、维护及依赖成本，记录取舍。星数不替代安全与许可证审查。 |

工具放 com.mugsun.core.tool 下。运行时不引入 Spring 或其他库。保持现有 JUnit Jupiter、AssertJ 的 test 范围，按需要使用 jqwik。

## 新建 Starter

1. 参考 mugsun-starter-holidays。父坐标 com.mugsun:mugsun-core，工具依赖用 `${mugsun.version}`，配置处理器 optional，starter-test 仅 test。根 pom.xml 的 modules 和 mugsun-bom/pom.xml 的 dependencyManagement 同步，BOM 版本用 `${project.version}`。
2. 用 @AutoConfiguration、@EnableConfigurationProperties 和 @ConditionalOnProperty 声明前缀与缺省行为。@ConditionalOnMissingBean 支持用户覆盖。把全类名单独写入模块的 `src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`。
3. 用 ApplicationContextRunner 验证默认、启停、属性绑定、非法配置根因和自定义 Bean。用 FilteredClassLoader 测可选依赖缺失。仅用 AutoConfigurations.of 显式加载会漏掉资源登记错误，另加以下断言并替换示例类名。

```java
assertThat(ImportCandidates.load(AutoConfiguration.class, getClass().getClassLoader()))
        .contains(MugsunIdempotencyAutoConfiguration.class.getName());
```

ImportCandidates 来自 org.springframework.boot.context.annotation。测试要同时验证资源发现和真实 Bean 行为。

## 验收与故障分流

在 Core 根目录用 JDK 21，按实际构件替换示例。测试至少包含变化的工具、BOM、Starter 和 i18n 消费者。保留管道的原始退出码。

```sh
mvn -B -pl mugsun-bom,mugsun-core-tool,mugsun-starter-i18n,mugsun-starter-idempotency -am test
mvn -B -Prelease -pl mugsun-core-tool,mugsun-starter-idempotency -am test-compile javadoc:jar -DskipTests
```

| 症状 | 下一步 |
| --- | --- |
| 父 POM 的 _remote.repositories 写入被拒，或离线显示 present, but unavailable | 核对仓库来源和缓存权限。两个命令都可追加 `-Dmaven.repo.local="$PWD/.m2-local"`，在获准的可写目录重新解析依赖。 |
| -o 缺 central-publishing-maven-plugin 或其依赖 | Maven -Prelease 在读 POM 时就解析扩展。允许联网时保留缓存参数，移除 -o 预热，再离线复验。无需 deploy。 |
| BuiltInTranslationsTest 报缺少键 | 按 [翻译契约](contracts.md) 同步 ResultCode 与 mugsun-core_en.properties，重跑整个选择集。SKIPPED 模块仍待验收。 |
| runner 通过但应用找不到 Bean 或属性未生效 | 分别核对 imports 断言、开关与可选依赖。环境预处理器另查 META-INF/spring.factories。非法属性测试只接受预期根因。 |
| Javadoc 报 malformed HTML 或警告 | -Prelease 配置 doclint=all,-missing，警告也失败。用 `{@code 1 <= length <= 128}` 包裹比较符，`{@code List<T>}` 包裹泛型，检查裸 `<`、`>`、`<=`、链接和参数。 |
| 构建成功但生成器找不到构件 | 核查 Maven Central 发布状态。已发布才按 [目录联动](catalog.md) 检查 mugsun-start/catalog/catalog.json。 |
