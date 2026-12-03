Imports System
Imports System.Collections.Generic
Imports System.Configuration
Imports System.Globalization
Imports System.IO
Imports System.Web
Imports System.Web.Script.Serialization
Imports MySql.Data.MySqlClient

Namespace Global.Modulo_Recursos_Humanos
    Public Class RecursosHumanosApi
        Implements IHttpHandler

        Private Shared ReadOnly Json As New JavaScriptSerializer() With {.MaxJsonLength = 1048576}

        Public ReadOnly Property IsReusable As Boolean Implements IHttpHandler.IsReusable
            Get
                Return True
            End Get
        End Property

        Private Shared Function ConnectionString() As String
            Dim password = ConfigurationManager.AppSettings("RH_MYSQL_PASSWORD")
            If String.IsNullOrEmpty(password) Then password = Environment.GetEnvironmentVariable("RH_MYSQL_PASSWORD")
            If String.IsNullOrEmpty(password) Then
                Throw New InvalidOperationException("Configura RH_MYSQL_PASSWORD en las variables de entorno del servidor para conectar con MySQL.")
            End If
            Dim settings As New MySqlConnectionStringBuilder() With {
                .Server = ConfigurationManager.AppSettings("RH_MYSQL_HOST"),
                .Port = UInteger.Parse(ConfigurationManager.AppSettings("RH_MYSQL_PORT"), CultureInfo.InvariantCulture),
                .Database = ConfigurationManager.AppSettings("RH_MYSQL_DATABASE"),
                .UserID = ConfigurationManager.AppSettings("RH_MYSQL_USER"),
                .Password = password,
                .CharacterSet = "utf8mb4",
                .ConnectionTimeout = 5,
                .SslMode = MySqlSslMode.Preferred,
                .AllowUserVariables = False
            }
            Return settings.ConnectionString
        End Function

        Public Sub ProcessRequest(context As HttpContext) Implements IHttpHandler.ProcessRequest
            context.Response.ContentEncoding = System.Text.Encoding.UTF8
            context.Response.ContentType = "application/json; charset=utf-8"
            context.Response.Cache.SetCacheability(HttpCacheability.NoCache)
            Try
                Dim action = If(context.Request.HttpMethod = "POST", "guardar-empleado", context.Request.QueryString("accion"))
                Select Case If(action, "resumen").ToLowerInvariant()
                    Case "resumen", ""
                        WriteJson(context, ReadSummary())
                    Case "empleados"
                        WriteJson(context, ReadEmployees(context.Request.QueryString("buscar")))
                    Case "catalogos"
                        WriteJson(context, ReadCatalogs())
                    Case "asistencia"
                        WriteJson(context, ReadAttendance())
                    Case "solicitudes", "ausencias"
                        WriteJson(context, ReadRequests())
                    Case "nomina"
                        WriteJson(context, ReadPayroll())
                    Case "organizacion"
                        WriteJson(context, ReadOrganization())
                    Case "guardar-empleado"
                        If context.Request.HttpMethod <> "POST" Then Throw New HttpException(405, "Método no permitido.")
                        SaveEmployee(context)
                    Case Else
                        Throw New HttpException(404, "Acción no encontrada.")
                End Select
            Catch ex As MySqlException
                Dim conflict = ex.Number = 1062 OrElse ex.Number = 1451 OrElse ex.Number = 1452
                context.Response.StatusCode = If(conflict, 409, 503)
                WriteJson(context, New With {.error = If(ex.Number = 1062, "La cédula o el correo ya pertenecen a otro colaborador.", If(ex.Number = 1451, "No se puede eliminar: este colaborador tiene registros relacionados.", If(ex.Number = 1452, "Revisa que el cargo, departamento y horario seleccionados existan.", "No fue posible consultar MySQL. Comprueba la conexión y que la base bd_talento_humano esté disponible.")))})
            Catch ex As HttpException
                context.Response.StatusCode = ex.GetHttpCode()
                WriteJson(context, New With {.error = ex.Message})
            Catch ex As InvalidOperationException
                context.Response.StatusCode = 503
                WriteJson(context, New With {.error = ex.Message})
            Catch ex As Exception
                context.Response.StatusCode = 500
                WriteJson(context, New With {.error = "No se pudo completar la solicitud. Comprueba los datos y vuelve a intentarlo."})
            End Try
        End Sub

        Private Shared Sub WriteJson(context As HttpContext, value As Object)
            context.Response.Write(Json.Serialize(value))
        End Sub

        Private Shared Function Query(sql As String, Optional configure As Action(Of MySqlCommand) = Nothing) As List(Of Dictionary(Of String, Object))
            Dim results As New List(Of Dictionary(Of String, Object))()
            Using connection As New MySqlConnection(ConnectionString())
                Using command As New MySqlCommand(sql, connection)
                    If configure IsNot Nothing Then configure(command)
                    connection.Open()
                    Using reader = command.ExecuteReader()
                        While reader.Read()
                            Dim row As New Dictionary(Of String, Object)(StringComparer.OrdinalIgnoreCase)
                            For index = 0 To reader.FieldCount - 1
                                row(reader.GetName(index)) = If(reader.IsDBNull(index), Nothing, reader.GetValue(index))
                            Next
                            results.Add(row)
                        End While
                    End Using
                End Using
            End Using
            Return results
        End Function

        Private Shared Function Scalar(sql As String) As Integer
            Using connection As New MySqlConnection(ConnectionString())
                Using command As New MySqlCommand(sql, connection)
                    connection.Open()
                    Return Convert.ToInt32(command.ExecuteScalar(), CultureInfo.InvariantCulture)
                End Using
            End Using
        End Function

        Private Shared Function ReadSummary() As Object
            Dim pending = Scalar("SELECT (SELECT COUNT(*) FROM VACACION WHERE LOWER(estado) IN ('pendiente','pendiente de aprobación','solicitada')) + (SELECT COUNT(*) FROM PERMISO_LABORAL WHERE LOWER(estado) IN ('pendiente','pendiente de aprobación','solicitada'))")
            Return New With {
                .totalColaboradores = Scalar("SELECT COUNT(*) FROM EMPLEADO"),
                .activos = Scalar("SELECT COUNT(*) FROM EMPLEADO WHERE LOWER(estado) IN ('activo','activa','active')"),
                .totalDepartamentos = Scalar("SELECT COUNT(*) FROM DEPARTAMENTO"),
                .pendientes = pending,
                .ingresosRecientes = Query("SELECT id_empleado AS id, nombres, apellidos, correo, fecha_ingreso AS fechaIngreso, estado, c.nombre AS cargo, d.nombre AS departamento FROM EMPLEADO e JOIN CARGO c ON c.id_cargo = e.id_cargo JOIN DEPARTAMENTO d ON d.id_departamento = e.id_departamento ORDER BY e.fecha_ingreso DESC LIMIT 5")
            }
        End Function

        Private Shared Function ReadEmployees(search As String) As Object
            Dim sql = "SELECT e.id_empleado AS id, e.cedula, e.nombres, e.apellidos, e.correo, e.telefono, e.salario, e.fecha_ingreso AS fechaIngreso, e.estado, e.id_cargo AS idCargo, e.id_departamento AS idDepartamento, e.id_horario AS idHorario, c.nombre AS cargo, d.nombre AS departamento FROM EMPLEADO e JOIN CARGO c ON c.id_cargo = e.id_cargo JOIN DEPARTAMENTO d ON d.id_departamento = e.id_departamento WHERE (@search = '' OR CONCAT(e.nombres, ' ', e.apellidos, ' ', e.cedula, ' ', e.correo, ' ', c.nombre, ' ', d.nombre) LIKE @pattern) ORDER BY e.apellidos, e.nombres LIMIT 250"
            Return Query(sql, Sub(command)
                                   command.Parameters.AddWithValue("@search", If(search, String.Empty).Trim())
                                   command.Parameters.AddWithValue("@pattern", "%" & If(search, String.Empty).Trim() & "%")
                               End Sub)
        End Function

        Private Shared Function ReadCatalogs() As Object
            Return New With {
                .cargos = Query("SELECT id_cargo AS id, nombre FROM CARGO ORDER BY nombre"),
                .departamentos = Query("SELECT id_departamento AS id, nombre FROM DEPARTAMENTO ORDER BY nombre"),
                .horarios = Query("SELECT id_horario AS id, CONCAT(DATE_FORMAT(hora_entrada, '%H:%i'), '–', DATE_FORMAT(hora_salida, '%H:%i'), ' · ', dias_laborales) AS nombre FROM HORARIO_LABORAL ORDER BY hora_entrada")
            }
        End Function

        Private Shared Function ReadAttendance() As Object
            Return Query("SELECT a.id_asistencia AS id, e.nombres, e.apellidos, c.nombre AS cargo, a.fecha, a.hora_entrada AS entrada, a.hora_salida AS salida, a.estado FROM ASISTENCIA a JOIN EMPLEADO e ON e.id_empleado = a.id_empleado JOIN CARGO c ON c.id_cargo = e.id_cargo ORDER BY a.fecha DESC, a.hora_entrada DESC LIMIT 100")
        End Function

        Private Shared Function ReadRequests() As Object
            Return Query("SELECT tipo, id, empleado, fechaInicio, fechaFin, detalle, estado FROM (SELECT 'Vacaciones' AS tipo, v.id_vacacion AS id, CONCAT(e.nombres, ' ', e.apellidos) AS empleado, v.fecha_inicio AS fechaInicio, v.fecha_fin AS fechaFin, CONCAT(v.dias_solicitados, ' días solicitados') AS detalle, v.estado FROM VACACION v JOIN EMPLEADO e ON e.id_empleado = v.id_empleado UNION ALL SELECT 'Permiso' AS tipo, p.id_permiso AS id, CONCAT(e.nombres, ' ', e.apellidos) AS empleado, p.fecha_inicio AS fechaInicio, p.fecha_fin AS fechaFin, p.motivo AS detalle, p.estado FROM PERMISO_LABORAL p JOIN EMPLEADO e ON e.id_empleado = p.id_empleado) solicitudes ORDER BY fechaInicio DESC LIMIT 100")
        End Function

        Private Shared Function ReadPayroll() As Object
            Return Query("SELECT n.id_nomina AS id, CONCAT(e.nombres, ' ', e.apellidos) AS empleado, e.cedula, pe.fecha_inicio AS periodoInicio, pe.fecha_fin AS periodoFin, n.salario_base AS salarioBase, n.bonificaciones, n.descuentos, n.total_pagar AS totalPagar, n.estado FROM NOMINA_EMPLEADO n JOIN EMPLEADO e ON e.id_empleado = n.id_empleado JOIN PERIODO_NOMINA pe ON pe.id_periodo = n.id_periodo ORDER BY pe.fecha_inicio DESC, e.apellidos, e.nombres LIMIT 100")
        End Function

        Private Shared Function ReadOrganization() As Object
            Return New With {
                .departamentos = Query("SELECT d.id_departamento AS id, d.nombre, d.descripcion, COUNT(e.id_empleado) AS colaboradores FROM DEPARTAMENTO d LEFT JOIN EMPLEADO e ON e.id_departamento = d.id_departamento GROUP BY d.id_departamento, d.nombre, d.descripcion ORDER BY d.nombre"),
                .cargos = Query("SELECT c.id_cargo AS id, c.nombre, c.descripcion, COUNT(e.id_empleado) AS colaboradores FROM CARGO c LEFT JOIN EMPLEADO e ON e.id_cargo = c.id_cargo GROUP BY c.id_cargo, c.nombre, c.descripcion ORDER BY c.nombre")
            }
        End Function

        Private Shared Function ReadPayload(context As HttpContext) As Dictionary(Of String, Object)
            Using input As New StreamReader(context.Request.InputStream, context.Request.ContentEncoding)
                Dim body = input.ReadToEnd()
                If String.IsNullOrWhiteSpace(body) OrElse body.Length > 65536 Then Throw New HttpException(400, "Los datos enviados no son válidos.")
                Return Json.Deserialize(Of Dictionary(Of String, Object))(body)
            End Using
        End Function

        Private Shared Function Value(data As Dictionary(Of String, Object), key As String) As String
            Dim item As Object = Nothing
            If data Is Nothing OrElse Not data.TryGetValue(key, item) OrElse item Is Nothing Then Return String.Empty
            Return Convert.ToString(item, CultureInfo.InvariantCulture).Trim()
        End Function

        Private Shared Function RequiredId(data As Dictionary(Of String, Object), key As String) As Integer
            Dim parsed As Integer
            If Not Integer.TryParse(Value(data, key), parsed) OrElse parsed <= 0 Then Throw New HttpException(400, "Selecciona un cargo, un departamento y un horario válidos.")
            Return parsed
        End Function

        Private Shared Sub SaveEmployee(context As HttpContext)
            Dim data = ReadPayload(context)
            Dim id As Integer
            If Not Integer.TryParse(Value(data, "id"), id) Then Throw New HttpException(400, "El identificador del colaborador no es válido.")
            Dim salary As Decimal
            If Not Decimal.TryParse(Value(data, "salario"), NumberStyles.Number, CultureInfo.InvariantCulture, salary) OrElse salary < 0 Then Throw New HttpException(400, "El salario mensual debe ser un número igual o mayor que cero.")
            Dim hireDate As DateTime
            If Not DateTime.TryParseExact(Value(data, "fecha_ingreso"), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, hireDate) Then Throw New HttpException(400, "Selecciona una fecha de ingreso válida.")
            For Each key In New String() {"nombres", "apellidos", "cedula", "correo"}
                If String.IsNullOrWhiteSpace(Value(data, key)) Then Throw New HttpException(400, "Completa nombres, apellidos, cédula y correo electrónico.")
            Next
            Dim sql As String
            If id > 0 Then
                sql = "UPDATE EMPLEADO SET id_cargo=@cargo,id_departamento=@departamento,id_horario=@horario,cedula=@cedula,nombres=@nombres,apellidos=@apellidos,correo=@correo,telefono=@telefono,salario=@salario,fecha_ingreso=@fecha,estado='Activo' WHERE id_empleado=@id"
            Else
                sql = "INSERT INTO EMPLEADO (id_cargo,id_departamento,id_horario,cedula,nombres,apellidos,correo,telefono,salario,fecha_ingreso,estado) VALUES (@cargo,@departamento,@horario,@cedula,@nombres,@apellidos,@correo,@telefono,@salario,@fecha,'Activo')"
            End If
            Using connection As New MySqlConnection(ConnectionString())
                Using command As New MySqlCommand(sql, connection)
                    command.Parameters.AddWithValue("@cargo", RequiredId(data, "id_cargo"))
                    command.Parameters.AddWithValue("@departamento", RequiredId(data, "id_departamento"))
                    command.Parameters.AddWithValue("@horario", RequiredId(data, "id_horario"))
                    command.Parameters.AddWithValue("@cedula", Value(data, "cedula"))
                    command.Parameters.AddWithValue("@nombres", Value(data, "nombres"))
                    command.Parameters.AddWithValue("@apellidos", Value(data, "apellidos"))
                    command.Parameters.AddWithValue("@correo", Value(data, "correo"))
                    command.Parameters.AddWithValue("@telefono", If(String.IsNullOrWhiteSpace(Value(data, "telefono")), CType(DBNull.Value, Object), Value(data, "telefono")))
                    command.Parameters.AddWithValue("@salario", salary)
                    command.Parameters.AddWithValue("@fecha", hireDate.Date)
                    If id > 0 Then command.Parameters.AddWithValue("@id", id)
                    connection.Open()
                    If command.ExecuteNonQuery() = 0 AndAlso id > 0 Then Throw New HttpException(404, "El colaborador ya no existe.")
                    WriteJson(context, New With {.ok = True, .id = If(id > 0, id, CInt(command.LastInsertedId)), .mensaje = If(id > 0, "Colaborador actualizado.", "Colaborador registrado con éxito.")})
                End Using
            End Using
        End Sub
    End Class
End Namespace
