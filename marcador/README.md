# Marcador de «Mi plan»

Tabla de puntos entre conocidos, al estilo de las recreativas. La app abre esta página con tres letras y unos puntos; aquí se guardan y se enseña la tabla del grupo.

## Ponerlo en marcha (una sola vez)

1. En Cloudflare, `Workers y Pages`, importa este repositorio con el nombre `mi-plan`.
2. En `Configuración > Compilaciones`, pon `/marcador` como directorio raíz.
3. En `Configuración > Variables y secretos`, añade un secreto llamado `CLAVES` con la clave de tu grupo: 10 caracteres o más. Para varios grupos, sepáralas con comas.
4. La dirección que te da, `https://….workers.dev`, es la que se pone en la app.

Después, cada cambio en este repositorio se pone en marcha solo.

## Qué se guarda

- Tres letras, sesiones, series, repeticiones, kilos, mejora y fuerza. Los menores no envían kilos, mejora ni fuerza.
- Nada más: ni nombres, ni edades, ni pesos, ni correos.
- Los datos se piden siempre en la Unión Europea (`jurisdiction('eu')`).
- Quien pasa 60 días sin publicar se borra solo. Cualquiera puede borrarse desde la app o desde la página.

## Seguridad

- Sin la clave del grupo no se ve ni se publica nada. Cambiar `CLAVES` cierra el grupo anterior.
- Cada jugador tiene una llave al azar que solo está en su app: nadie puede publicar con las letras de otro. Aquí solo se guarda su huella.
- El servidor tira todo lo que no sea un número posible. Lo que no comprueba es si es verdad: cada uno publica lo que ha apuntado.

Letras: Press Start 2P y Barlow, con SIL Open Font License 1.1.
