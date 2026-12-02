using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Windows.Forms;

namespace ModuloTesoreria
{
    // --- MODELOS EN MEMORIA (Alineados a sistema_ventas) ---
    public class CajaItem
    {
        public int IdCaja { get; set; }
        public string NombreCaja { get; set; } = "";
        public string Estado { get; set; } = "ABIERTA";
        public decimal SaldoInicial { get; set; }
        public decimal SaldoActual { get; set; }
    }

    public class CuentaBancariaItem
    {
        public int IdCuenta { get; set; }
        public string NumeroCuenta { get; set; } = "";
        public string Banco { get; set; } = "";
        public decimal SaldoInicial { get; set; }
        public decimal SaldoBancos { get; set; }
    }

    public class MovimientoItem
    {
        public int IdMovimiento { get; set; }
        public string Origen { get; set; } = "";
        public string TipoOperacion { get; set; } = "COBRO";
        public decimal Monto { get; set; }
        public DateTime FechaHora { get; set; }
    }

    public class CarteraItem
    {
        public int IdCartera { get; set; }
        public string ClienteRef { get; set; } = "";
        public string NivelRiesgo { get; set; } = "BAJO";
        public decimal TotalRecuperar { get; set; }
    }

    public class ProyeccionItem
    {
        public int IdProyeccion { get; set; }
        public DateTime Periodo { get; set; }
        public decimal LiquidezProyectada { get; set; }
        public string Detalle { get; set; } = "";
    }

    // --- INTERFAZ PRINCIPAL DEL MÓDULO ---
    public class TesoreriaForm : Form
    {
        // Paleta oscura (Negro + Azul/Morado oscuro)
        private readonly Color bgDark = Color.FromArgb(15, 17, 26);
        private readonly Color bgPanel = Color.FromArgb(24, 27, 42);
        private readonly Color accentPurple = Color.FromArgb(98, 70, 234);
        private readonly Color accentBlue = Color.FromArgb(37, 56, 115);
        private readonly Color textLight = Color.FromArgb(235, 238, 248);

        // Datos en memoria
        private readonly List<CajaItem> cajas = new();
        private readonly List<CuentaBancariaItem> cuentas = new();
        private readonly List<MovimientoItem> movimientos = new();
        private readonly List<CarteraItem> carteras = new();
        private readonly List<ProyeccionItem> proyecciones = new();

        // Tablas (DataGridView)
        private DataGridView dgvCaja = null!, dgvBanco = null!, dgvMov = null!, dgvCartera = null!, dgvProy = null!;
        private ComboBox cmbMovDestino = null!, cmbMovTipo = null!, cmbMovOrigenTipo = null!;
        private Label lblResumenFlujo = null!;

        public TesoreriaForm()
        {
            Text = "ERP Sistema de Ventas - Módulo de Tesorería";
            Size = new Size(1180, 720);
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = bgDark;
            ForeColor = textLight;
            Font = new Font("Segoe UI", 9.5F);

            CargarDatosIniciales();
            ConstruirInterfaz();
            RefrescarTodo();
        }

        private void CargarDatosIniciales()
        {
            cajas.Add(new CajaItem { IdCaja = 1, NombreCaja = "Caja Principal", Estado = "ABIERTA", SaldoInicial = 500m, SaldoActual = 500m });
            cajas.Add(new CajaItem { IdCaja = 2, NombreCaja = "Caja Secundaria", Estado = "CERRADA", SaldoInicial = 200m, SaldoActual = 200m });

            cuentas.Add(new CuentaBancariaItem { IdCuenta = 1, NumeroCuenta = "2100458923", Banco = "Banco Pichincha", SaldoInicial = 4500m, SaldoBancos = 4500m });
            cuentas.Add(new CuentaBancariaItem { IdCuenta = 2, NumeroCuenta = "1400987654", Banco = "Banco Guayaquil", SaldoInicial = 2300m, SaldoBancos = 2300m });

            carteras.Add(new CarteraItem { IdCartera = 1, ClienteRef = "Factura #001-001", NivelRiesgo = "BAJO", TotalRecuperar = 850m });
            carteras.Add(new CarteraItem { IdCartera = 2, ClienteRef = "Factura #001-002", NivelRiesgo = "ALTO", TotalRecuperar = 1200m });
        }

        private void ConstruirInterfaz()
        {
            // 1. BARRA SUPERIOR DE NAVEGACIÓN (Módulos del ERP sin conectar aún)
            var topBar = new FlowLayoutPanel
            {
                Dock = DockStyle.Top,
                Height = 52,
                BackColor = bgPanel,
                Padding = new Padding(10, 8, 10, 8),
                WrapContents = false
            };

            string[] modulos = { "Menú Principal", "Ventas", "Facturación", "Inventario", "Tesorería", "Contabilidad", "Clientes", "RRHH", "Reportes" };
            foreach (var mod in modulos)
            {
                bool esActual = mod == "Tesorería";
                var btn = new Button
                {
                    Text = mod,
                    Width = mod == "Menú Principal" ? 130 : 108,
                    Height = 34,
                    FlatStyle = FlatStyle.Flat,
                    BackColor = esActual ? accentPurple : accentBlue,
                    ForeColor = Color.White,
                    Cursor = Cursors.Hand,
                    Margin = new Padding(3, 0, 3, 0)
                };
                btn.FlatAppearance.BorderSize = 0;

                if (!esActual)
                {
                    btn.Click += (s, e) => MessageBox.Show(
                        $"El botón '{mod}' está reservado para la integración con el Menú Principal.",
                        "Módulo pendiente de conexión",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Information);
                }
                topBar.Controls.Add(btn);
            }

            // 2. PESTAÑAS DE LOS 5 PROCESOS DE TESORERÍA
            var tabs = new TabControl { Dock = DockStyle.Fill };
            tabs.TabPages.Add(CrearTabCaja());
            tabs.TabPages.Add(CrearTabBancos());
            tabs.TabPages.Add(CrearTabMovimientos());
            tabs.TabPages.Add(CrearTabCartera());
            tabs.TabPages.Add(CrearTabProyeccion());

            Controls.Add(tabs);
            Controls.Add(topBar);
        }

        // --- TAB 1: CAJA ---
        private TabPage CrearTabCaja()
        {
            var tab = new TabPage("1. Caja") { BackColor = bgDark, ForeColor = textLight };
            var panelForm = CrearPanelSuperior(70);

            var txtNombre = CrearTextBox("Nombre caja...", 180);
            var txtSaldo = CrearTextBox("Saldo inicial...", 120);
            var btnAgregar = CrearBoton("Abrir / Crear Caja", 150, accentPurple);
            var btnCambiarEstado = CrearBoton("Abrir / Cerrar Seleccionada", 200, accentBlue);

            btnAgregar.Click += (s, e) =>
            {
                if (string.IsNullOrWhiteSpace(txtNombre.Text) || !decimal.TryParse(txtSaldo.Text, out decimal saldo) || saldo < 0)
                {
                    MessageBox.Show("Ingresa un nombre válido y un saldo inicial >= 0.");
                    return;
                }
                cajas.Add(new CajaItem
                {
                    IdCaja = cajas.Count + 1,
                    NombreCaja = txtNombre.Text.Trim(),
                    Estado = "ABIERTA",
                    SaldoInicial = saldo,
                    SaldoActual = saldo
                });
                txtNombre.Clear(); txtSaldo.Clear();
                RefrescarTodo();
            };

            btnCambiarEstado.Click += (s, e) =>
            {
                if (dgvCaja.CurrentRow?.DataBoundItem is CajaItem item)
                {
                    item.Estado = item.Estado == "ABIERTA" ? "CERRADA" : "ABIERTA";
                    RefrescarTodo();
                }
            };

            panelForm.Controls.AddRange(new Control[] { CrearLabel("Nombre:"), txtNombre, CrearLabel("Saldo Inicial:"), txtSaldo, btnAgregar, btnCambiarEstado });
            dgvCaja = CrearGrid();
            tab.Controls.Add(dgvCaja);
            tab.Controls.Add(panelForm);
            return tab;
        }

        // --- TAB 2: CUENTAS BANCARIAS ---
        private TabPage CrearTabBancos()
        {
            var tab = new TabPage("2. Cuentas Bancarias") { BackColor = bgDark, ForeColor = textLight };
            var panelForm = CrearPanelSuperior(70);

            var txtNum = CrearTextBox("10 dígitos", 140);
            var txtBanco = CrearTextBox("Nombre banco", 160);
            var txtSaldo = CrearTextBox("Saldo inicial", 120);
            var btnAgregar = CrearBoton("Registrar Cuenta", 150, accentPurple);

            btnAgregar.Click += (s, e) =>
            {
                if (txtNum.Text.Trim().Length != 10 || string.IsNullOrWhiteSpace(txtBanco.Text) || !decimal.TryParse(txtSaldo.Text, out decimal saldo) || saldo < 0)
                {
                    MessageBox.Show("El número de cuenta debe tener 10 dígitos, banco válido y saldo >= 0.");
                    return;
                }
                cuentas.Add(new CuentaBancariaItem
                {
                    IdCuenta = cuentas.Count + 1,
                    NumeroCuenta = txtNum.Text.Trim(),
                    Banco = txtBanco.Text.Trim(),
                    SaldoInicial = saldo,
                    SaldoBancos = saldo
                });
                txtNum.Clear(); txtBanco.Clear(); txtSaldo.Clear();
                RefrescarTodo();
            };

            panelForm.Controls.AddRange(new Control[] { CrearLabel("N° Cuenta:"), txtNum, CrearLabel("Banco:"), txtBanco, CrearLabel("Saldo:"), txtSaldo, btnAgregar });
            dgvBanco = CrearGrid();
            tab.Controls.Add(dgvBanco);
            tab.Controls.Add(panelForm);
            return tab;
        }

        // --- TAB 3: MOVIMIENTOS DE DINERO ---
        private TabPage CrearTabMovimientos()
        {
            var tab = new TabPage("3. Movimientos de Dinero") { BackColor = bgDark, ForeColor = textLight };
            var panelForm = CrearPanelSuperior(75);

            cmbMovOrigenTipo = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Width = 100 };
            cmbMovOrigenTipo.Items.AddRange(new[] { "CAJA", "BANCO" });
            cmbMovOrigenTipo.SelectedIndex = 0;
            cmbMovOrigenTipo.SelectedIndexChanged += (s, e) => ActualizarComboDestinos();

            cmbMovDestino = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Width = 180 };

            cmbMovTipo = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Width = 120 };
            cmbMovTipo.Items.AddRange(new[] { "COBRO", "PAGO", "DEVOLUCION" });
            cmbMovTipo.SelectedIndex = 0;

            var txtMonto = CrearTextBox("Monto", 100);
            var btnRegistrar = CrearBoton("Registrar Movimiento", 160, accentPurple);

            btnRegistrar.Click += (s, e) =>
            {
                if (cmbMovDestino.SelectedItem == null || !decimal.TryParse(txtMonto.Text, out decimal monto) || monto <= 0)
                {
                    MessageBox.Show("Selecciona un destino e ingresa un monto mayor a 0.");
                    return;
                }

                string tipo = cmbMovTipo.SelectedItem!.ToString()!;
                decimal signo = tipo == "COBRO" ? 1 : -1;
                string origenTxt = "";

                if (cmbMovOrigenTipo.SelectedItem!.ToString() == "CAJA")
                {
                    var caja = cajas[cmbMovDestino.SelectedIndex];
                    if (caja.Estado == "CERRADA") { MessageBox.Show("La caja seleccionada está CERRADA."); return; }
                    if (caja.SaldoActual + (monto * signo) < 0) { MessageBox.Show("Saldo insuficiente en caja."); return; }
                    caja.SaldoActual += monto * signo;
                    origenTxt = $"Caja: {caja.NombreCaja}";
                }
                else
                {
                    var cta = cuentas[cmbMovDestino.SelectedIndex];
                    if (cta.SaldoBancos + (monto * signo) < 0) { MessageBox.Show("Saldo insuficiente en banco."); return; }
                    cta.SaldoBancos += monto * signo;
                    origenTxt = $"Banco: {cta.Banco} ({cta.NumeroCuenta})";
                }

                movimientos.Add(new MovimientoItem
                {
                    IdMovimiento = movimientos.Count + 1,
                    Origen = origenTxt,
                    TipoOperacion = tipo,
                    Monto = monto,
                    FechaHora = DateTime.Now
                });
                txtMonto.Clear();
                RefrescarTodo();
            };

            panelForm.Controls.AddRange(new Control[]
            {
                CrearLabel("Medio:"), cmbMovOrigenTipo,
                CrearLabel("Destino:"), cmbMovDestino,
                CrearLabel("Tipo:"), cmbMovTipo,
                CrearLabel("Monto:"), txtMonto,
                btnRegistrar
            });

            dgvMov = CrearGrid();
            tab.Controls.Add(dgvMov);
            tab.Controls.Add(panelForm);
            return tab;
        }

        // --- TAB 4: CARTERA DE COBRANZA ---
        private TabPage CrearTabCartera()
        {
            var tab = new TabPage("4. Cartera de Cobranza") { BackColor = bgDark, ForeColor = textLight };
            var panelForm = CrearPanelSuperior(70);

            var txtRef = CrearTextBox("Factura / Cliente", 160);
            var cmbRiesgo = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Width = 100 };
            cmbRiesgo.Items.AddRange(new[] { "BAJO", "MEDIO", "ALTO", "CRITICO" });
            cmbRiesgo.SelectedIndex = 0;
            var txtDeuda = CrearTextBox("Monto deuda", 110);
            var btnAgregar = CrearBoton("Agregar a Cartera", 150, accentPurple);
            var btnAbonar = CrearBoton("Marcar Recuperado ($100)", 180, accentBlue);

            btnAgregar.Click += (s, e) =>
            {
                if (string.IsNullOrWhiteSpace(txtRef.Text) || !decimal.TryParse(txtDeuda.Text, out decimal deuda) || deuda <= 0)
                {
                    MessageBox.Show("Ingresa referencia y monto válido.");
                    return;
                }
                carteras.Add(new CarteraItem
                {
                    IdCartera = carteras.Count + 1,
                    ClienteRef = txtRef.Text.Trim(),
                    NivelRiesgo = cmbRiesgo.SelectedItem!.ToString()!,
                    TotalRecuperar = deuda
                });
                txtRef.Clear(); txtDeuda.Clear();
                RefrescarTodo();
            };

            btnAbonar.Click += (s, e) =>
            {
                if (dgvCartera.CurrentRow?.DataBoundItem is CarteraItem item && item.TotalRecuperar > 0)
                {
                    item.TotalRecuperar = Math.Max(0, item.TotalRecuperar - 100m);
                    RefrescarTodo();
                }
            };

            panelForm.Controls.AddRange(new Control[] { CrearLabel("Ref:"), txtRef, CrearLabel("Riesgo:"), cmbRiesgo, CrearLabel("Total:"), txtDeuda, btnAgregar, btnAbonar });
            dgvCartera = CrearGrid();
            tab.Controls.Add(dgvCartera);
            tab.Controls.Add(panelForm);
            return tab;
        }

        // --- TAB 5: PROYECCIÓN DE FLUJO ---
        private TabPage CrearTabProyeccion()
        {
            var tab = new TabPage("5. Proyección de Flujo") { BackColor = bgDark, ForeColor = textLight };
            var panelForm = CrearPanelSuperior(75);

            var dtpPeriodo = new DateTimePicker { Format = DateTimePickerFormat.Short, Width = 120 };
            var btnCalcular = CrearBoton("Calcular y Guardar Proyección", 220, accentPurple);
            lblResumenFlujo = new Label { AutoSize = true, ForeColor = Color.LightSkyBlue, Padding = new Padding(10, 8, 0, 0) };

            btnCalcular.Click += (s, e) =>
            {
                decimal totalCajas = cajas.Sum(c => c.SaldoActual);
                decimal totalBancos = cuentas.Sum(b => b.SaldoBancos);
                decimal totalCartera = carteras.Sum(c => c.TotalRecuperar);
                decimal liquidez = totalCajas + totalBancos + totalCartera;

                proyecciones.Add(new ProyeccionItem
                {
                    IdProyeccion = proyecciones.Count + 1,
                    Periodo = dtpPeriodo.Value.Date,
                    LiquidezProyectada = liquidez,
                    Detalle = $"Cajas: ${totalCajas:N2} | Bancos: ${totalBancos:N2} | Cartera: ${totalCartera:N2}"
                });
                RefrescarTodo();
            };

            panelForm.Controls.AddRange(new Control[] { CrearLabel("Periodo:"), dtpPeriodo, btnCalcular, lblResumenFlujo });
            dgvProy = CrearGrid();
            tab.Controls.Add(dgvProy);
            tab.Controls.Add(panelForm);
            return tab;
        }

        // --- UTILIDADES Y REFRESCO ---
        private void RefrescarTodo()
        {
            dgvCaja.DataSource = null; dgvCaja.DataSource = cajas.ToList();
            dgvBanco.DataSource = null; dgvBanco.DataSource = cuentas.ToList();
            dgvMov.DataSource = null; dgvMov.DataSource = movimientos.ToList();
            dgvCartera.DataSource = null; dgvCartera.DataSource = carteras.ToList();
            dgvProy.DataSource = null; dgvProy.DataSource = proyecciones.ToList();
            ActualizarComboDestinos();

            decimal liquidezActual = cajas.Sum(c => c.SaldoActual) + cuentas.Sum(b => b.SaldoBancos) + carteras.Sum(c => c.TotalRecuperar);
            lblResumenFlujo.Text = $"Liquidez estimada actual: ${liquidezActual:N2}";
        }

        private void ActualizarComboDestinos()
        {
            cmbMovDestino.Items.Clear();
            if (cmbMovOrigenTipo.SelectedItem?.ToString() == "CAJA")
                foreach (var c in cajas) cmbMovDestino.Items.Add($"{c.NombreCaja} (${c.SaldoActual:N2})");
            else
                foreach (var b in cuentas) cmbMovDestino.Items.Add($"{b.Banco} - {b.NumeroCuenta} (${b.SaldoBancos:N2})");

            if (cmbMovDestino.Items.Count > 0) cmbMovDestino.SelectedIndex = 0;
        }

        private FlowLayoutPanel CrearPanelSuperior(int altura) => new()
        {
            Dock = DockStyle.Top,
            Height = altura,
            BackColor = bgPanel,
            Padding = new Padding(12, 16, 12, 10)
        };

        private Label CrearLabel(string texto) => new()
        {
            Text = texto,
            AutoSize = true,
            ForeColor = textLight,
            Padding = new Padding(6, 6, 2, 0)
        };

        private TextBox CrearTextBox(string placeholder, int ancho) => new()
        {
            PlaceholderText = placeholder,
            Width = ancho,
            BackColor = bgDark,
            ForeColor = textLight,
            BorderStyle = BorderStyle.FixedSingle
        };

        private Button CrearBoton(string texto, int ancho, Color color)
        {
            var btn = new Button
            {
                Text = texto,
                Width = ancho,
                Height = 30,
                FlatStyle = FlatStyle.Flat,
                BackColor = color,
                ForeColor = Color.White,
                Cursor = Cursors.Hand,
                Margin = new Padding(8, 0, 4, 0)
            };
            btn.FlatAppearance.BorderSize = 0;
            return btn;
        }

        private DataGridView CrearGrid() => new()
        {
            Dock = DockStyle.Fill,
            BackgroundColor = bgDark,
            ForeColor = Color.Black,
            AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill,
            ReadOnly = true,
            AllowUserToAddRows = false,
            SelectionMode = DataGridViewSelectionMode.FullRowSelect,
            BorderStyle = BorderStyle.None
        };
    }
}