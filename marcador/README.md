# Marcador de «Mi plan»

Tabla de puntos entre conocidos. La app abre esta página con un nombre o nick, un nivel y unos puntos; aquí se guardan y se enseña la tabla del grupo.

Cada persona sale con una barra de discos en proporción a quien va en cabeza, y arriba se ve el puesto propio y lo que falta para alcanzar a la persona de delante.

## Grupos

Cada persona puede crear los suyos desde la app. La app genera un código de 12 símbolos: 11 salen de una llave al azar que se queda en el móvil de quien crea el grupo, y el último comprueba los demás. Quien tiene esa llave puede expulsar a alguien o borrar el grupo. El nombre del grupo no llega aquí.

## Ponerlo en marcha (una sola vez)

1. En Cloudflare, `Workers y Pages`, importa este repositorio con el nombre `mi-plan`.
2. En `Configuración > Compilaciones`, pon `/marcador` como directorio raíz.
3. La dirección que te da, `https://….workers.dev`, es la que se pone en la app.
4. El nombre de la cuenta que sale en esa dirección se cambia en `Workers y Pages`, `Tu subdominio`. Después hay que volver a publicar el marcador y montar las apps con la dirección nueva: la antigua deja de funcionar.

Después, cada cambio en este repositorio se pone en marcha solo. El secreto `CLAVES` solo hace falta para los grupos de las versiones antiguas de la app (1.15 y 1.19).

## Qué se guarda

- El nombre o nick que elige cada persona (de 2 a 12 letras), su nivel, sesiones, series, repeticiones, kilos, mejora y fuerza. Los menores no envían nivel, kilos, mejora ni fuerza.
- Nada más: ni edades, ni pesos, ni correos.
- Los datos se piden siempre en la Unión Europea (`jurisdiction('eu')`).
- Quien pasa 60 días sin publicar se borra solo, y el grupo entero cuando no queda nadie. Cualquiera puede borrarse desde la app o desde la página.
- De quien es expulsado quedan su nombre y la huella de su llave en ese grupo, para que no vuelva a entrar.

## Seguridad

- Sin el código no se ve ni se publica nada, y no se puede adivinar.
- Cada jugador tiene una llave al azar que solo está en su app: nadie puede publicar con el nombre de otro. Aquí solo se guarda su huella, distinta en cada grupo.
- Topes: 100 personas por grupo, 60 peticiones por minuto y 40 grupos nuevos al día.
- El servidor tira todo lo que no sea un número posible. Lo que no comprueba es si es verdad: cada uno publica lo que ha apuntado.

Letra: Barlow, con SIL Open Font License 1.1.
