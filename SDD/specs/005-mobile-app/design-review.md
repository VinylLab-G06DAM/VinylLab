# Revisión visual de la primera entrega Android

Referencia: [página 2, Screens](https://www.figma.com/design/w4pDWJzOAFTZbUZoLuRzCV/VinylLab?node-id=0-1).
Estado: pendiente de validación con el equipo.

| Pantalla | Contraste y adaptación |
|---|---|
| Inicio | Se usaron la cabecera oscura, la ilustración de surcos del diseño y las cinco pestañas. Los accesos llevan a los flujos operativos. La composición con cita destacada y carruseles queda para otra revisión. |
| Acceso | Se usaron la cabecera, los surcos, las pestañas de acceso y el formulario con control para mostrar la contraseña. Las validaciones y la exploración como invitado siguen los flujos disponibles. Falta un contrato para recuperar contraseña. |
| Ficha de discos | La cabecera oscura, los datos de la edición y la disponibilidad usan el contrato de vinilos. La portada llega de la API. Si falta, se usa el icono del disco del diseño. La compra, el alquiler y el listado de pistas requieren flujos o campos adicionales. |
| Ficha de servicios | La ficha de limpieza usa la ilustración exportada y la estructura de título, descripción, duración, precio y acción de reserva. La ilustración se aplica a los servicios de limpieza. |
| Reservas | Próximas e Historial usan el patrón de pestañas y fichas con fecha. Los estados vienen de la API. Para crear una reserva se introducen fecha y hora y la API valida la franja. El contrato actual carece de consulta de franjas, política de cobro por cancelación y referencia pública de la reserva. |
| Catálogos, registro y perfil | Discos usa una rejilla, búsqueda por título o artista y filtros por los géneros disponibles. Se reutilizaron los estilos comunes. Falta contrastar estas pantallas en detalle con sus fotogramas. Los servicios no tienen un campo de categoría y el perfil no tiene estadísticas ni favoritos. |

Las capturas detalladas recuperadas cubren Inicio (`76:986`), Acceso
(`101:2878`), Ficha de disco (`101:1874`), Ficha de servicio (`47:1096`)
y Reservas (`101:2227`, `101:2428`). El conector de Figma alcanzó su cuota
y el enlace directo requiere iniciar sesión. Queda por revisar la fidelidad
de los fotogramas restantes y acordar
las diferencias de alcance con el equipo. La aplicación conserva las barras
del sistema Android y respeta sus áreas seguras.

En un emulador Android con Expo Go se comprobaron Inicio, Acceso, ambos
catálogos y sus fichas. Se inició sesión desde la ficha de un servicio y
se creó y canceló una reserva con las APIs locales y datos de prueba.

Con TalkBack activo se verificaron el movimiento del foco desde Inicio y
la apertura del catálogo y de una ficha con doble toque. También se inició
sesión con una cuenta ficticia y se abrió el perfil. Se creó una reserva,
se comprobó que seguía visible al reabrir Expo Go y se confirmó su
cancelación con TalkBack. El historial mostró el estado «Cancelada».

Las tarjetas exponen el artista o la duración, el precio y el estado de
disponibilidad en su etiqueta accesible. Las fechas de reserva se exponen
en español con mes y año. La prueba del emulador comprueba foco y
activación. Queda por probar el audio y repetir el recorrido sin
interrupciones en un dispositivo real.
