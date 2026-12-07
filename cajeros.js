let procesandoCajero = false;
let intervaloCajeros = null;

// des/habilita los botones de accion mientras se guarda un cambio en Supabase
function bloquearBotonesCajeros(bloquear) {
    const botones = document.querySelectorAll(
        "#contenedorCajas button, #tablaCola button, button[onclick='guardarAnuncios()'], button[onclick='reiniciarSistema()']",
    );
    
    for (let i = 0; i < botones.length; i++) {
        // deshabilita boton Finalizar cuando caja esta vacia
        botones[i].disabled = bloquear || botones[i].classList.contains("btn-secondary");
    }
}

// Verifica si ya existe una sesion activa en Supabase antes de mostrar el panel
async function iniciarCajeros() {
    if (!db) {
        errorConexion("Cliente Supabase no cargado");
        return;
    }

    // consulta si hay una sesion activa
    const { data, error } = await db.auth.getSession();
    if (error) {
        errorConexion(error);
        return;
    }

    // Si hay sesion abierta muestra el panel, si no muestra el formulario de login
    if (data.session) {
        mostrarPanelCajeros(data.session.user);
    } else {
        document.getElementById("vistaLogin").classList.remove("d-none");
    }
}

// Oculta el login, muestra el panel de cajeros y arranca la actualizacion cada 2 segundos
function mostrarPanelCajeros(usuario) {
    document.getElementById("vistaLogin").classList.add("d-none");
    document.getElementById("vistaPanel").classList.remove("d-none");
    document.getElementById("correoUsuario").textContent = usuario.email;

    cargarFormularioAnuncios();
    actualizarVistaCajeros();
    if (!intervaloCajeros) {
        intervaloCajeros = setInterval(actualizarVistaCajeros, 2000);
    }
}

// Valida el correo y contrasena contra Supabase Auth para dar acceso al panel
async function iniciarSesion(event) {
    // para que no se recargue la pagina al enviar el formulario
    event.preventDefault();

    if (!db) {
        errorConexion("Cliente Supabase no cargado");
        return;
    }

    const correo = document.getElementById("loginCorreo").value.trim();
    const contrasena = document.getElementById("loginContrasena").value;
    const btnLogin = document.getElementById("btnLogin");

    btnLogin.disabled = true;
    const { data, error } = await db.auth.signInWithPassword({
        email: correo,
        password: contrasena,
    });
    btnLogin.disabled = false;

    if (error) {
        mostrarMensaje("Correo o contrasena incorrectos.");
        return;
    }

    // Limpia la contrasena del formulario y entra al panel
    document.getElementById("loginContrasena").value = "";
    mostrarPanelCajeros(data.user);
}

// Cierra la sesion activa en Supabase, detiene el refresco automatico y vuelve al login
async function cerrarSesion() {
    if (!db) return;
    await db.auth.signOut();

    if (intervaloCajeros) {
        clearInterval(intervaloCajeros);
        intervaloCajeros = null;
    }

    document.getElementById("vistaPanel").classList.add("d-none");
    document.getElementById("vistaLogin").classList.remove("d-none");
}

async function actualizarVistaCajeros() {
    // Trae de Supabase la fila de espera y el estado actual de las cajas, estadisticas e historial
    const cola = await obtenerCola();
    const estado = await obtenerEstado();
    // Si fallo la conexion con Supabase, detiene la funcion
    if (!cola || !estado) return;

    const totalEmitidos = estado.normal + estado.vip + estado.preferencial;
    document.getElementById("statEspera").textContent = cola.tamano;
    document.getElementById("statAtendidos").textContent = estado.atendidos;
    document.getElementById("statTotal").textContent = totalEmitidos;
    document.getElementById("statNormal").textContent = estado.normal;
    document.getElementById("statVip").textContent = estado.vip;
    document.getElementById("statPreferencial").textContent =
        estado.preferencial;

    const contenedorCajas = document.getElementById("contenedorCajas");
    contenedorCajas.innerHTML = "";
    let activas = 0;

    for (let i = 0; i < estado.cajas.length; i++) {
        const caja = estado.cajas[i];
        if (caja.activa) {
            activas++;
            const claseCard = caja.cliente ? "border-success caja-activa" : "";
            
            const badgeEstado = caja.cliente
                ? `<span class="badge bg-success"><i class="fa-solid fa-user-check"></i> Atendiendo</span>`
                : `<span class="badge text-bg-light border">Libre</span>`;

            // info del cliente atendido si hay o un mensaje de disponible
            const clienteInfo = caja.cliente
                ? `<div class="bg-success-subtle rounded p-2 my-2">
                        <span class="badge bg-dark">${caja.cliente.tipo}</span>
                        <strong class="text-success">${caja.cliente.turno}</strong><br>
                        ${caja.cliente.nombre}<br>
                        <small class="text-muted">DNI: ${caja.cliente.dni || "N/A"} | ${caja.cliente.tramite || "General"}</small>
                   </div>`
                : `<p class="text-muted my-3">Disponible</p>`;

            const claseBtnFinalizar = caja.cliente
                ? "btn-primary"
                : "btn-secondary";

            // cada caja su estado cliente y botones para llamar siguiente o finalizar
            contenedorCajas.innerHTML += `
                <div class="col-md-4 mb-3">
                    <div class="card h-100 ${claseCard}">
                        <div class="card-body d-flex flex-column">
                            <h5 class="mb-1">
                                <button class="btn btn-outline-danger btn-sm float-end" onclick="cambiarEstadoCaja(${i})" title="Deshabilitar caja">
                                    <i class="fa-solid fa-power-off"></i> Cerrar
                                </button>
                                <i class="fa-solid fa-cash-register text-success"></i> ${caja.nombre}
                                <button class="btn btn-sm text-secondary p-0" onclick="editarNombreCaja(${i})" title="Cambiar nombre">
                                    <i class="fa-solid fa-pen"></i>
                                </button>
                            </h5>
                            <p class="mb-1">${badgeEstado}</p>
                            ${clienteInfo}
                            <div class="mt-auto pt-2">
                                <button class="btn btn-success btn-sm" onclick="llamarSiguiente(${i})">
                                    Llamar Siguiente
                                </button>
                                <button class="btn ${claseBtnFinalizar} btn-sm" onclick="finalizarAtencion(${i})" ${!caja.cliente ? "disabled" : ""}>
                                    Finalizar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        } else {
            // caja inactiva y un boton para habilitarla
            contenedorCajas.innerHTML += `
                <div class="col-md-4 mb-3">
                    <div class="card h-100 bg-light text-muted">
                        <div class="card-body d-flex flex-column">
                            <h5 class="mb-2">
                                <span class="badge bg-secondary float-end">Inactiva</span>
                                <i class="fa-solid fa-cash-register"></i> ${caja.nombre}
                                <button class="btn btn-sm text-secondary" onclick="editarNombreCaja(${i})" title="Cambiar nombre">
                                    <i class="fa-solid fa-pen"></i>
                                </button>
                            </h5>
                            <p class="small">Ventanilla cerrada</p>
                            <button class="btn btn-outline-success btn-sm mt-auto" onclick="cambiarEstadoCaja(${i})">
                                <i class="fa-solid fa-power-off"></i> Habilitar Caja
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }
    }

    document.getElementById("contadorCajasActivas").textContent =
        `${activas} / ${estado.cajas.length} habilitadas`;

    // Recorre la cola en espera y llena la tabla de clientes por atender
    const tablaCola = document.getElementById("tablaCola");
    tablaCola.innerHTML = "";

    if (cola.primero === null) {
        tablaCola.innerHTML = `<tr><td colspan="7" class="text-center">No hay clientes en espera</td></tr>`;
    } else {
        let actual = cola.primero;
        let i = 0;

        while (actual !== null) {
            const item = actual.valor;
            const claseFila = i === 0 ? "table-success" : "";
            const etiquetaSigue =
                i === 0 ? ` <span class="badge bg-success">Sigue</span>` : "";

            tablaCola.innerHTML += `
                <tr class="${claseFila}">
                    <td><i class="fa-solid fa-user-clock text-primary"></i> <strong>${item.turno}</strong>${etiquetaSigue}</td>
                    <td>${item.nombre}</td>
                    <td>${item.dni || "N/A"}</td>
                    <td>${item.tramite || "General"}</td>
                    <td>${item.tipo}</td>
                    <td>${item.hora}</td>
                    <td>
                        <button class="btn btn-outline-danger btn-sm" onclick="retirarCliente(${i})" title="Retirar de la fila">
                            <i class="fa-solid fa-user-xmark"></i>
                        </button>
                    </td>
                </tr>
            `;

            actual = actual.siguiente;
            i++;
        }
    }

    // Recorre la lista doblemente enlazada y llena la tabla de clientes ya atendidos
    const tablaAtendidos = document.getElementById("tablaAtendidos");
    tablaAtendidos.innerHTML = "";
    const historial = estado.historialAtendidos;

    if (historial.cabeza === null) {
        tablaAtendidos.innerHTML = `<tr><td colspan="7" class="text-center">Aun no hay clientes atendidos</td></tr>`;
    } else {
        let actual = historial.cabeza;
        while (actual !== null) {
            const item = actual.valor;
            tablaAtendidos.innerHTML += `
                <tr>
                    <td><i class="fa-solid fa-circle-check text-success"></i> <strong>${item.turno}</strong></td>
                    <td>${item.nombre}</td>
                    <td>${item.dni || "N/A"}</td>
                    <td>${item.tramite || "General"}</td>
                    <td>${item.tipo}</td>
                    <td>${item.caja || "-"}</td>
                    <td>${item.horaAtencion}</td>
                </tr>
            `;
            actual = actual.siguiente;
        }
    }

    // Mantiene los botones bloqueados si el refresco automatico ocurre mientras se guarda algo
    
    bloquearBotonesCajeros(procesandoCajero);

}

async function cambiarEstadoCaja(indiceCaja) {
    if (procesandoCajero) return;
    procesandoCajero = true;
    bloquearBotonesCajeros(true);

    // Consulta en Supabase el estado actual de las cajas
    const estado = await obtenerEstado();
    if (!estado) {
        procesandoCajero = false;
        bloquearBotonesCajeros(false);
        return;
    }
    const caja = estado.cajas[indiceCaja];

    if (caja.activa && caja.cliente !== null) {
        mostrarMensaje(
            "No puede cerrar una caja mientras esta atendiendo a un cliente. Finalice la atencion primero.",
        );
        procesandoCajero = false;
        bloquearBotonesCajeros(false);
        await actualizarVistaCajeros();
        return;
    }

    // Guarda en Supabase si la caja quedo habilitada o cerrada
    // SQL: UPDATE cajas SET activa = !caja.activa WHERE id = caja.id;
    await db.from("cajas").update({ activa: !caja.activa }).eq("id", caja.id);

    procesandoCajero = false;
    await actualizarVistaCajeros();
}

async function editarNombreCaja(indiceCaja) {
    if (procesandoCajero) return;

    // Consulta en Supabase los datos actuales de las cajas
    const estado = await obtenerEstado();
    if (!estado) return;
    const caja = estado.cajas[indiceCaja];
    const nuevoNombre = prompt(
        "Ingrese el nuevo nombre para " + caja.nombre + ":",
        caja.nombre,
    );

    if (nuevoNombre !== null && nuevoNombre.trim() !== "") {
        procesandoCajero = true;
        bloquearBotonesCajeros(true);

        // Actualiza el nombre de la caja en Supabase
        // SQL: UPDATE cajas SET nombre = nuevoNombre WHERE id = caja.id;
        await db
            .from("cajas")
            .update({ nombre: nuevoNombre.trim() })
            .eq("id", caja.id);

        procesandoCajero = false;
        await actualizarVistaCajeros();
    }
}

async function retirarCliente(indice) {
    if (procesandoCajero) return;

    // Trae de Supabase la fila actual para saber a quien retirar
    const cola = await obtenerCola();
    if (!cola) return;

    let actual = cola.primero;
    let i = 0;
    while (actual !== null && i < indice) {
        actual = actual.siguiente;
        i++;
    }

    if (!actual) return;
    const cliente = actual.valor;

    if (
        confirm(
            `¿Retirar de la fila al turno ${cliente.turno} (${cliente.nombre})?`,
        )
    ) {
        procesandoCajero = true;
        bloquearBotonesCajeros(true);

        cola.quitarEn(indice);
        // Marca el turno como 'retirado' en Supabase para que ya no salga en la cola
        // SQL: UPDATE turnos SET estado = 'retirado' WHERE id = cliente.id;
        await db
            .from("turnos")
            .update({ estado: "retirado" })
            .eq("id", cliente.id);

        procesandoCajero = false;
        await actualizarVistaCajeros();
    }
}

async function llamarSiguiente(indiceCaja) {
    if (procesandoCajero) return;
    procesandoCajero = true;
    bloquearBotonesCajeros(true);

    // Trae de Supabase la fila de espera y las cajas antes de hacer el llamado
    const cola = await obtenerCola();
    const estado = await obtenerEstado();
    if (!cola || !estado) {
        procesandoCajero = false;
        bloquearBotonesCajeros(false);
        return;
    }

    const caja = estado.cajas[indiceCaja];
    if (!caja.activa) {
        mostrarMensaje("Esta caja esta inactiva.");
        procesandoCajero = false;
        bloquearBotonesCajeros(false);
        await actualizarVistaCajeros();
        return;
    }

    if (cola.tamano === 0) {
        mostrarMensaje("No hay clientes en la cola.");
        procesandoCajero = false;
        bloquearBotonesCajeros(false);
        await actualizarVistaCajeros();
        return;
    }

    // Si la caja ya estaba atendiendo a alguien, lo marca como 'atendido' en Supabase
    if (caja.cliente !== null) {
        const horaAtencion = new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false,
        });
        // SQL: UPDATE turnos SET estado = 'atendido', caja_nombre = caja.nombre, hora_atencion = horaAtencion WHERE id = caja.cliente.id;
        await db
            .from("turnos")
            .update({
                estado: "atendido",
                caja_nombre: caja.nombre,
                hora_atencion: horaAtencion,
            })
            .eq("id", caja.cliente.id);
    }

    const siguiente = cola.descolar();

    // Cambia el estado del nuevo cliente a 'atendiendo' en Supabase
    // SQL: UPDATE turnos SET estado = 'atendiendo', caja_nombre = caja.nombre WHERE id = siguiente.id;
    await db
        .from("turnos")
        .update({ estado: "atendiendo", caja_nombre: caja.nombre })
        .eq("id", siguiente.id);

    // Asigna ese turno a la caja ocupada en Supabase
    // SQL: UPDATE cajas SET turno_id = siguiente.id WHERE id = caja.id;
    await db.from("cajas").update({ turno_id: siguiente.id }).eq("id", caja.id);

    // Guarda el ultimo turno llamado para que se muestre en grande en la pantalla publica
    // SQL: UPDATE configuracion SET ultimo_turno = siguiente.turno, ultimo_nombre = siguiente.nombre, ultimo_caja = caja.nombre WHERE id = 1;
    await db
        .from("configuracion")
        .update({
            ultimo_turno: siguiente.turno,
            ultimo_nombre: siguiente.nombre,
            ultimo_caja: caja.nombre,
        })
        .eq("id", 1);

    procesandoCajero = false;
    await actualizarVistaCajeros();
}

async function finalizarAtencion(indiceCaja) {
    if (procesandoCajero) return;
    procesandoCajero = true;
    bloquearBotonesCajeros(true);

    // Consulta en Supabase que cliente tiene asignado esa caja
    const estado = await obtenerEstado();
    if (!estado) {
        procesandoCajero = false;
        bloquearBotonesCajeros(false);
        return;
    }
    const caja = estado.cajas[indiceCaja];

    if (caja.cliente !== null) {
        const horaAtencion = new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false,
        });
        // Marca el turno como 'atendido' y guarda la hora y caja en Supabase
        // SQL: UPDATE turnos SET estado = 'atendido', caja_nombre = caja.nombre, hora_atencion = horaAtencion WHERE id = caja.cliente.id;
        await db
            .from("turnos")
            .update({
                estado: "atendido",
                caja_nombre: caja.nombre,
                hora_atencion: horaAtencion,
            })
            .eq("id", caja.cliente.id);

        // Deja la caja libre en Supabase quitandole el turno asignado
        // SQL: UPDATE cajas SET turno_id = null WHERE id = caja.id;
        await db.from("cajas").update({ turno_id: null }).eq("id", caja.id);
    }

    procesandoCajero = false;
    await actualizarVistaCajeros();
}

async function cargarFormularioAnuncios() {
    // Lee de Supabase las tasas de cambio y publicidad actuales para llenar los campos
    const estado = await obtenerEstado();
    if (!estado) return;
    document.getElementById("inputCompra").value = estado.anuncios.compra;
    document.getElementById("inputVenta").value = estado.anuncios.venta;
    document.getElementById("inputCompraEuro").value =
        estado.anuncios.compraEuro;
    document.getElementById("inputVentaEuro").value = estado.anuncios.ventaEuro;
    document.getElementById("inputPublicidad").value =
        estado.anuncios.publicidad;
}

async function guardarAnuncios() {
    // Verifica que exista conexion con Supabase y que no haya otra accion en curso
    if (!db || procesandoCajero) return;

    procesandoCajero = true;
    bloquearBotonesCajeros(true);

    // Actualiza en Supabase los precios del dolar, euro y el aviso bancario
    // SQL: UPDATE configuracion SET compra_usd = ..., venta_usd = ..., compra_eur = ..., venta_eur = ..., publicidad = ... WHERE id = 1;
    const { error } = await db
        .from("configuracion")
        .update({
            compra_usd: document.getElementById("inputCompra").value,
            venta_usd: document.getElementById("inputVenta").value,
            compra_eur: document.getElementById("inputCompraEuro").value,
            venta_eur: document.getElementById("inputVentaEuro").value,
            publicidad: document.getElementById("inputPublicidad").value,
        })
        .eq("id", 1);

    procesandoCajero = false;
    bloquearBotonesCajeros(false);

    // Muestra aviso si Supabase fallo al guardar los anuncios
    if (error) {
        errorConexion(error);
        return;
    }
    mostrarMensaje("Anuncios actualizados en la pantalla publica.");
}

async function reiniciarSistema() {
    // Verifica que exista conexion con Supabase y que no haya otra accion en curso
    if (!db || procesandoCajero) return;

    if (confirm("¿Desea reiniciar todos los turnos, cajas y estadisticas?")) {
        procesandoCajero = true;
        bloquearBotonesCajeros(true);

        // Marca como 'retirados' los clientes que quedaron sin atender en esta simulacion
        // SQL: UPDATE turnos SET estado = 'retirado' WHERE estado IN ('espera', 'atendiendo') AND archivado = false;
        await db
            .from("turnos")
            .update({ estado: "retirado" })
            .in("estado", ["espera", "atendiendo"])
            .eq("archivado", false);

        // Archiva todos los turnos de hoy para que las estadisticas vuelvan a 0 sin borrar el historial
        // SQL: UPDATE turnos SET archivado = true WHERE archivado = false;
        await db
            .from("turnos")
            .update({ archivado: true })
            .eq("archivado", false);

        // Deja todas las cajas libres quitandoles el turno asignado
        // SQL: UPDATE cajas SET turno_id = null WHERE id >= 1;
        await db.from("cajas").update({ turno_id: null }).gte("id", 1);

        // Limpia el ultimo turno llamado de la pantalla publica
        // SQL: UPDATE configuracion SET ultimo_turno = null, ultimo_nombre = null, ultimo_caja = null WHERE id = 1;
        await db
            .from("configuracion")
            .update({
                ultimo_turno: null,
                ultimo_nombre: null,
                ultimo_caja: null,
            })
            .eq("id", 1);

        procesandoCajero = false;
        await actualizarVistaCajeros();
    }
}

function verContrasena() {
    const input = document.getElementById("loginContrasena");
    // si el input es password lo cambia a text y alreves
    const oculta = input.type === "password";
    input.type = oculta ? "text" : "password";
    document.getElementById("btnVerContrasena").innerHTML = `<i class="fa-solid ${oculta ? "fa-eye-slash" : "fa-eye"}"></i>`;
}