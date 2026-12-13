# Cómo publicar Isla Nube (paso a paso)

Esta guía es para que Isla Nube tenga su propio link y puedan jugarla desde
sus celulares, cada quien en su casa. No necesitas saber programar: solo hay
que hacer clics en GitHub y en Render. Calcula unos 20 minutos la primera vez.

**Resumen:** el código vive en GitHub (`jorgecarreonusa-create/jueguitofachero`)
y Render lo toma de ahí, lo compila y lo deja en línea en un link como
`https://isla-nube.onrender.com`. Cada vez que el código cambie en la rama
`main`, Render lo vuelve a publicar solo.

---

## Paso 1. Pasar el juego a la rama `main` en GitHub

El juego se subió a GitHub en una rama llamada **`juego-completo`**. Render va a
publicar lo que esté en la rama **`main`**, así que primero hay que unirlas
con una *pull request* (una "solicitud para juntar cambios"):

1. Entra a <https://github.com/jorgecarreonusa-create/jueguitofachero> con tu
   cuenta de GitHub.
2. Arriba verás un aviso amarillo que dice **"juego-completo had recent
   pushes"** con un botón verde **"Compare & pull request"**. Tócalo.
   - Si no ves el aviso: entra a la pestaña **"Pull requests"** → botón verde
     **"New pull request"** → en **"compare:"** elige `juego-completo` (deja
     **"base:"** en `main`).
3. Revisa que arriba diga `base: main ← compare: juego-completo` y toca
   **"Create pull request"**.
4. En la página que se abre, baja y toca el botón verde **"Merge pull
   request"** y luego **"Confirm merge"**.
5. Listo: aparece un globito morado que dice **"Merged"**. Ya todo está en
   `main`. (Si GitHub ofrece **"Delete branch"**, puedes tocarlo o dejarlo;
   no afecta al juego.)

> **Otra opción (sin pull request):** en el Paso 3, en el campo **Branch**,
> escribe `juego-completo` en lugar de `main`. Funciona igual, pero los cambios
> futuros tendrían que ir a esa rama.

---

## Paso 2. Crear tu cuenta en Render

1. Abre <https://render.com> y toca **"Get Started"** (o **"Sign up"**).
2. Elige **"GitHub"** para registrarte con tu cuenta de GitHub (así Render
   puede ver el repositorio). Acepta los permisos que pide GitHub.
3. Si te pide nombre de "workspace", pon el que quieras (por ejemplo
   `Sheggy y Nayo`).

El plan **Free** (gratuito) alcanza para este juego: Render regala 750 horas
de servidor al mes, más de lo que tiene un mes completo. Tiene un detalle: si
nadie juega durante 15 minutos, el servidor **se duerme** y tarda cerca de un
minuto en despertar la siguiente vez (ver "Preguntas frecuentes").

---

## Paso 3. Crear el servicio web

1. En el panel de Render toca **"+ New"** (arriba a la derecha) →
   **"Web Service"**.
2. En **"Source Code"** elige **"Git Provider"** → **GitHub**. Si no aparece
   `jueguitofachero`, toca **"Configure account"** (o "Configure GitHub App"),
   dale acceso al repositorio `jueguitofachero` y vuelve.
3. Selecciona **`jorgecarreonusa-create/jueguitofachero`** y toca
   **"Connect"**.
4. Llena el formulario así (lo que no aparezca aquí, déjalo como está):

   | Campo | Qué poner |
   |---|---|
   | **Name** | `isla-nube` (será parte del link) |
   | **Language** / Runtime | `Node` |
   | **Branch** | `main` |
   | **Region** | `Virginia (US East)` (la más cercana a Honduras) |
   | **Root Directory** | (vacío) |
   | **Build Command** | `npm ci --omit=dev && npm run build` |
   | **Start Command** | `npm start` |
   | **Instance Type** | **Free** |

5. Abre **"Advanced"** (o "Environment Variables") y agrega:
   - Variable de entorno: **Key** `NODE_VERSION`, **Value** `22`.
   - **Health Check Path**: `/health`.
6. Toca **"Deploy Web Service"** (o "Create Web Service").

Render empezará a compilar. Verás un registro con muchas líneas; tarda unos 2
o 3 minutos. Cuando arriba diga **"Live"** en verde, ya está publicado.

> **Atajo opcional (Blueprint):** el repositorio incluye un archivo
> `render.yaml` con toda esta configuración. En lugar de los pasos 1–5 puedes
> tocar **"+ New" → "Blueprint"**, elegir el repositorio y aceptar. El
> resultado es el mismo.

---

## Paso 4. Obtener el link

Arriba a la izquierda, debajo del nombre `isla-nube`, Render muestra el link,
algo como:

```
https://isla-nube.onrender.com
```

(Si el nombre ya estaba ocupado, Render le agrega letras, por ejemplo
`https://isla-nube-x7k2.onrender.com`.) Ese es el link del juego: mándaselo a
Nayo por WhatsApp.

Para comprobar que el servidor está vivo puedes abrir el link agregando
`/health` al final: debe mostrar algo como `{"ok":true,...}`.

---

## Paso 5. Abrirlo en el celular y ponerlo en la pantalla de inicio

Abrir el link desde la pantalla de inicio hace que el juego se vea en pantalla
completa, como una app.

**Android (Chrome):**
1. Abre el link en **Chrome**.
2. Toca el menú **⋮** (arriba a la derecha) → **"Agregar a la pantalla
   principal"** o **"Instalar app"** → **"Instalar"/"Agregar"**.
3. Aparece el ícono de la islita en tu pantalla. Ábrelo desde ahí.

**iPhone (Safari):**
1. Abre el link en **Safari** (tiene que ser Safari).
2. Toca el botón **Compartir** (cuadrito con flecha hacia arriba).
3. Baja y toca **"Agregar a inicio"** → **"Agregar"**.
4. Ábrelo desde el ícono de la islita.

Pongan el teléfono **horizontal**: si está vertical, el juego pide girarlo.
La primera vez que toquen la pantalla se activa el sonido (así lo exige el
iPhone).

---

## Paso 6. Jugar juntos

1. Cada uno abre el juego. La primera vez pregunta **"¿Quién va a jugar en
   este teléfono?"**: cada quien elige su nombre.
2. Uno toca **"💌 Crear sala para jugar juntos"**: aparece un código de 4
   letras (por ejemplo `KTRM`).
3. Le pasa el código al otro, que toca **"🔑 Unirme con código"** y lo
   escribe.
4. ¡Listo! Ya están en la misma isla. Si se cae el internet o el celular
   cambia de wifi a datos, el juego se reconecta solo a la misma sala.
5. La próxima vez, el inicio muestra **"💞 Volver a la sala …"** con su
   código, para entrar directo.

También se puede jugar **solo** desde el menú de inicio; la isla se guarda
igual y al volver a jugar juntos se sincroniza.

---

## Preguntas frecuentes

**Abrí el juego y dice "Despertando la isla…".**
Es normal en el plan gratuito: el servidor se durmió porque nadie jugaba.
Espera hasta un minuto y entra solo. Mientras, puedes tocar **"Jugar solo
mientras"**. Mientras ustedes estén jugando, el servidor no se duerme.

**¿Se pierde la isla si el servidor se duerme o se reinicia?**
No. La isla y el progreso se guardan en los dos teléfonos, no en el
servidor. Al entrar a una sala, el juego usa la versión más reciente y se la
pasa al otro.

**¿Cómo hago un respaldo?**
Menú **☰ → ⚙️ Ajustes → 💾 Datos → "⬇️ Exportar respaldo"**. Se descarga un
archivo. Para recuperarlo, en el mismo lugar usa **"⬆️ Importar respaldo"**.
Háganlo de vez en cuando, sobre todo antes de cambiar de celular o de borrar
datos del navegador.

**Cambié algo en el código, ¿cómo lo actualizo?**
Cada vez que se sube un cambio a `main`, Render lo vuelve a publicar solo en
2 o 3 minutos. Los jugadores solo tienen que cerrar y abrir el juego.

**El deploy falló en Render.**
Abre la pestaña **"Logs"** o **"Events"** del servicio. Revisa que el
**Build Command** sea exactamente `npm ci --omit=dev && npm run build`, que el
**Start Command** sea `npm start` y que exista la variable `NODE_VERSION` =
`22`. Luego toca **"Manual Deploy" → "Deploy latest commit"**.

**¿Cuesta algo?**
No, si eliges **Instance Type: Free**. Render no cobra por ese plan. Si algún
día Render cambiara sus condiciones, el juego funciona en cualquier hosting
que corra Node.js 20.19 o más nuevo con WebSockets: solo hay que usar los
mismos comandos de compilación (`npm ci --omit=dev && npm run build`) e inicio
(`npm start`).
