# Windows PowerShell 5.1。只接收本机 Node 父进程通过标准输入交付的已审核批次。
# 每次请求建立独立连接，整份脚本共用一个会话。GO 由 core.js 识别。
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$invariant = [Globalization.CultureInfo]::InvariantCulture
function Invoke-LessonBatches($request) {
    $clock = [Diagnostics.Stopwatch]::StartNew()
    $messages = [Collections.Generic.List[object]]::new()
    $sets = [Collections.Generic.List[object]]::new()
    $conn = $null
    $batch = 0
    $completed = 0
    $offset = 0
    $failed = $false
    $connected = $false
    try {
        $cs = [System.Data.SqlClient.SqlConnectionStringBuilder]::new()
        $cs['Data Source'] = [string]$request.server
        $cs['Initial Catalog'] = [string]$request.db
        $cs['Integrated Security'] = $true
        $cs['Connect Timeout'] = 5
        $cs['Pooling'] = $false
        $cs['Application Name'] = 'Xinghuo E24 classroom'
        $conn = [System.Data.SqlClient.SqlConnection]::new($cs.ConnectionString)
        $conn.Open()
        $connected = $true
        # 保留默认 SqlException 行为。仅低级别信息进入此事件。
        $conn.add_InfoMessage({
            param($sender, $ev)
            foreach ($entry in $ev.Errors) {
                $messages.Add(@{kind='info'; number=$entry.Number; severity=$entry.Class; line=$entry.LineNumber + $offset; batch=$batch; text=$entry.Message})
            }
        })
        foreach ($part in $request.batches) {
            $batch++
            $offset = [int]$part.start - 1
            if ($conn.Database -ne $request.db) { throw '连接上下文已改变，未继续执行。' }
            $cmd = $conn.CreateCommand()
            $cmd.CommandText = [string]$part.sql
            $cmd.CommandTimeout = 120
            $reader = $null
            try {
                $reader = $cmd.ExecuteReader()
                do {
                    if ($reader.FieldCount -eq 0) { continue }
                    $cols = [Collections.Generic.List[string]]::new()
                    for ($i=0; $i -lt $reader.FieldCount; $i++) {
                        $name = $reader.GetName($i)
                        if (!$name) { $name = "(无列名 $($i+1))" }
                        $cols.Add($name)
                    }
                    $rows = [Collections.Generic.List[object]]::new()
                    $truncated = $false
                    while ($reader.Read()) {
                        if ($rows.Count -ge 1000) { $truncated = $true; continue }
                        $row = [object[]]::new($reader.FieldCount)
                        for ($i=0; $i -lt $reader.FieldCount; $i++) {
                            $v = $reader.GetValue($i)
                            if ($v -is [DBNull]) { $row[$i] = $null }
                            elseif ($v -is [DateTime]) { $row[$i]=$v.ToString('yyyy-MM-dd HH:mm:ss.fff',$invariant) }
                            elseif ($v -is [byte[]]) { $row[$i]='0x'+([BitConverter]::ToString($v) -replace '-','') }
                            else { $row[$i]=[Convert]::ToString($v,$invariant) }
                        }
                        $rows.Add($row)
                    }
                    $sets.Add(@{batch=$batch;columns=$cols.ToArray();rows=$rows.ToArray();truncated=$truncated})
                } while ($reader.NextResult())
                if ($reader.RecordsAffected -ge 0) {
                    $messages.Add(@{kind='info';batch=$batch;number=0;text="($($reader.RecordsAffected) 行受影响)"})
                }
            } finally {
                if ($reader) { $reader.Dispose() }
                $cmd.Dispose()
            }
            $completed++
        }
    } catch {
        $failed = $true
        $ex=$_.Exception
        while ($ex.InnerException -and !($ex -is [System.Data.SqlClient.SqlException])) { $ex=$ex.InnerException }
        if ($ex -is [System.Data.SqlClient.SqlException]) {
            foreach ($err in $ex.Errors) {
                $messages.Add(@{kind='error'; number=$err.Number; severity=$err.Class; line=$err.LineNumber + $offset; batch=$batch; text=$err.Message})
            }
        } else {
            $messages.Add(@{kind='error';number=0;batch=$batch;text=$ex.Message})
        }
    } finally {
        if ($conn) { $conn.Dispose() }
        $clock.Stop()
    }
    return @{connected=$connected;error=$failed;database=$request.db;completed=$completed;elapsedMs=$clock.ElapsedMilliseconds;results=$sets.ToArray();messages=$messages.ToArray()}
}
while ($null -ne ($line = [Console]::ReadLine())) {
    try {
        $req = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($line)) | ConvertFrom-Json
        $response = Invoke-LessonBatches $req
        [Console]::WriteLine((ConvertTo-Json -InputObject $response -Depth 10 -Compress))
    } catch {
        [Console]::WriteLine('{"error":true,"connected":false,"messages":[{"kind":"error","text":"SQL bridge response failed."}],"results":[]}')
    }
}
