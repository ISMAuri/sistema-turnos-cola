let procesandoTicket = false;

function bloquearBotonesTicket(bloquear) {
    const botones = document.querySelectorAll(".d-grid button");
    for (let i = 0; i < botones.length; i++) {
        botones[i].disabled = bloquear;
    }
}

function iniciarTicket() {
    actualizarCajasTicket();
    setInterval(actualizarCajasTicket, 2000);
}

async function actualizarCajasTicket() {
    // Trae de Supabase la cola en espera y el estado actual de las cajas
    const cola = await obtenerCola();
    const estado = await obtenerEstado();
    // Si fallo la conexion con Supabase, detiene la funcion
    if (!cola || !estado) return;

    document.getElementById("esperaActual").textContent = cola.tamano;

    const contenedor = document.getElementById("cajasTicket");
    contenedor.innerHTML = "";

    for (let i = 0; i < estado.cajas.length; i++) {
        const caja = estado.cajas[i];
        if (!caja.activa) continue;

        const turnoActual = caja.cliente ? caja.cliente.turno : "Libre";
        const nombreActual = caja.cliente ? caja.cliente.nombre : "Disponible";
        const badgeColor = caja.cliente ? "bg-primary" : "bg-success";

        contenedor.innerHTML += `
            <div class="col-md-4 mb-3">
                <div class="card ${caja.cliente ? "caja-activa" : ""}">
                    <div class="card-body">
                        <strong><i class="fa-solid fa-cash-register"></i> ${caja.nombre}:</strong> <span class="badge ${badgeColor}">${turnoActual}</span>
                        <div class="text-muted small mt-1">${nombreActual}</div>
                    </div>
                </div>
            </div>
        `;
    }
}

async function tomarTurno(tipo) {
    if (procesandoTicket) return;

    const inputNombre = document.getElementById("nombreCliente");
    const inputDni = document.getElementById("dniCliente");
    const selectTramite = document.getElementById("tramiteCliente");

    const dni = inputDni.value.trim();
    if (dni === "") {
        mostrarMensaje("Por favor, ingrese su DNI.");
        return;
    }

    if (dni.length !== 13) {
        mostrarMensaje("El DNI debe tener exactamente 13 digitos.");
        return;
    }

    for (let i = 0; i < dni.length; i++) {
        if (dni[i] < "0" || dni[i] > "9") {
            mostrarMensaje("El DNI solo debe contener numeros.");
            return;
        }
    }

    const nombreIngresado = inputNombre.value.trim();
    if (nombreIngresado !== "") {
        for (let i = 0; i < nombreIngresado.length; i++) {
            if (nombreIngresado[i] >= "0" && nombreIngresado[i] <= "9") {
                mostrarMensaje("El nombre no puede contener numeros.");
                return;
            }
        }
    }

    procesandoTicket = true;
    bloquearBotonesTicket(true);

    // Consulta en Supabase la cola actual y cuantos tickets se han emitido hoy
    const cola = await obtenerCola();
    const estado = await obtenerEstado();
    // Si fallo la conexion con Supabase, desbloquea los botones y no deja sacar el ticket
    if (!cola || !estado) {
        procesandoTicket = false;
        bloquearBotonesTicket(false);
        return;
    }

    const nombre = nombreIngresado || "Cliente";
    const tramite = selectTramite.value;

    let codigo = "";
    if (tipo === "Normal") {
        codigo = "N-" + String(estado.normal + 1).padStart(2, "0");
    } else if (tipo === "VIP") {
        codigo = "V-" + String(estado.vip + 1).padStart(2, "0");
    } else if (tipo === "Preferencial") {
        codigo = "P-" + String(estado.preferencial + 1).padStart(2, "0");
    }

    const hora = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
    });

    // Guarda el nuevo turno en la tabla 'turnos' de Supabase y devuelve el registro creado con su ID
    // SQL: INSERT INTO turnos (turno, nombre, dni, tramite, tipo, hora, estado, orden, archivado) VALUES (...) RETURNING *;
    const { data, error } = await db
        .from("turnos")
        .insert({
            turno: codigo,
            nombre: nombre,
            dni: dni,
            tramite: tramite,
            tipo: tipo,
            hora: hora,
            estado: "espera",
            orden: 0,
            archivado: false,
        })
        .select()
        .single();

    // Muestra aviso si Supabase dio error al guardar el turno
    if (error) {
        errorConexion(error);
        procesandoTicket = false;
        bloquearBotonesTicket(false);
        return;
    }

    if (tipo === "Normal") {
        cola.encolar(data);
    } else if (tipo === "VIP") {
        cola.encolarMedio(data);
    } else if (tipo === "Preferencial") {
        cola.encolarPrimero(data);
    }

    cola.imprimir();
    // Actualiza en Supabase la posicion de todos los clientes en la fila tras insertar el nuevo turno
    await guardarOrdenCola(cola);

    document.getElementById("placeholderTicket").classList.add("d-none");
    document.getElementById("zonaTicket").classList.remove("d-none");
    document.getElementById("ticketTurno").textContent = codigo;
    document.getElementById("ticketNombre").textContent = nombre;
    document.getElementById("ticketDni").textContent = "DNI: " + dni;
    document.getElementById("ticketTramite").textContent =
        "Tramite: " + tramite;
    document.getElementById("ticketTipo").textContent = "Prioridad: " + tipo;
    document.getElementById("ticketHora").textContent = "Hora: " + hora;
    document.getElementById("ticketEspera").textContent =
        "Personas en cola: " + cola.tamano;

    inputNombre.value = "";
    inputDni.value = "";
    selectTramite.selectedIndex = 0;

    procesandoTicket = false;
    bloquearBotonesTicket(false);
}
