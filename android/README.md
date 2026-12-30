# Open3DCalc — App Android (Capacitor 8)

Empacotamento Android offline do bundle web (`dist-web/`) com **Capacitor 8.7.2**.

## Especificações

- **Application ID:** `com.open3dcalc`
- **Versão:** `versionCode 1` · `versionName "1.0"`
- **SDKs:** `minSdkVersion 24` (Android 7.0+) · `compileSdkVersion 36` · `targetSdkVersion 36`
- **Identidade:** ícone `V2c`, wordmark bicolor `N1` (`Open` + `3DCalc`), paleta **A · Índigo Técnico** (`#3730A3` primária, `#4F46E5` acento, `#101724` fundo escuro/splash)
- **Service Worker:** desativado no build mobile (`VITE_CAPACITOR_BUILD=true`) para evitar cache duplo dentro do WebView

## Fluxo de build

Na raiz do repositório:

```sh
npm run build:mobile   # Gera dist-web/ sem service worker e garante dist-web/index.html
npm run android:sync   # Copia o bundle web para android/app/src/main/assets/public/
npm run android:apk    # Executa ./gradlew assembleDebug
```

O APK de depuração é gerado em:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

### Pré-requisitos locais

- Node.js 22+
- JDK 21 (`JAVA_HOME`)
- Android SDK com `platform-tools`, `platforms;android-36` e `build-tools` (`ANDROID_HOME`)

Se o Maven Central retornar HTTP 429 ao baixar dependências Gradle, use um init script temporário apontando para o mirror oficial do Google (`https://maven-central.storage-download.googleapis.com/maven2/`):

```sh
./gradlew --init-script /caminho/para/maven-mirror.gradle assembleDebug
```

## Release e assinatura (Play Store)

Nunca versione keystores, senhas ou arquivos de assinatura neste repositório (`.gitignore` já bloqueia `*.keystore`, `*.jks`, `*.apk` e `*.aab`).

1. Gere a keystore de release **fora** do repositório:
   ```sh
   keytool -genkey -v \
     -keystore ~/.android-keys/open3dcalc-release.jks \
     -alias open3dcalc \
     -keyalg RSA -keysize 4096 -validity 10000
   ```
2. Configure a assinatura via variáveis de ambiente ou `~/.gradle/gradle.properties` (ou `android/keystore.properties` não versionado) e gere o bundle assinado:
   ```sh
   cd android && ./gradlew bundleRelease
   ```
3. Guarde backup seguro da keystore e das senhas — a perda impede atualizações futuras na Google Play Store.
