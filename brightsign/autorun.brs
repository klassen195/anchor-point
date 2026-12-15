' Anchor Point signage - BrightSign LS3
' Forces DHCP on Ethernet, then loads the kiosk URL.
' Copy ONLY this file to the SD card root as autorun.brs

Sub Main()
  url = "https://kootenaifire.vercel.app/signage/view/ouB2p--LmYjGu3eVvxwgMcgFX8FpzWCYmoB64mMI6t4"

  WriteAsciiFile("signage-log.txt", "boot" + chr(10))

  msgPort = CreateObject("roMessagePort")
  rect = CreateObject("roRectangle", 0, 0, 1920, 1080)

  status = CreateObject("roTextWidget", rect, 4, 2, 0)
  status.SetBackgroundColor(&hFF0B1F3A)
  status.SetForegroundColor(&hFFFFFFFF)
  ShowLines(status, ["Anchor Point signage", "Enabling Ethernet DHCP...", "", ""])

  ' Use "eth0" string so object creates even if interface was odd after setup
  nc = CreateObject("roNetworkConfiguration", "eth0")
  if type(nc) = "roNetworkConfiguration" then
    nc.SetDHCP()
    ok = nc.Apply()
    WriteAsciiFile("signage-log.txt", "dhcp apply=" + BoolStr(ok) + chr(10))
  else
    WriteAsciiFile("signage-log.txt", "eth0 object failed" + chr(10))
  endif

  ' Listen for cable/link events
  hotplug = CreateObject("roNetworkHotplug")
  if type(hotplug) = "roNetworkHotplug" then
    hotplug.SetPort(msgPort)
  endif

  ip = ""
  n = 0
  while n < 45
    info = GetEthInfo()
    ip = info.ip
    line2 = "link=" + BoolStr(info.link) + "  dhcp=" + BoolStr(info.dhcp)
    line3 = "IP: "
    if ip <> "" then
      line3 = line3 + ip
    else
      line3 = line3 + "(none)  try " + StrI(n + 1) + "/45"
    endif
    ShowLines(status, ["Waiting for Ethernet IP", line2, line3, "Check switch/DHCP if link=false"])
    WriteAsciiFile("signage-log.txt", line2 + " " + line3 + chr(10))

    if ip <> "" then exit while

    ' Drain hotplug / timeout 2s
    msg = wait(2000, msgPort)
    n = n + 1
  end while

  if ip = "" then
    ShowLines(status, ["No Ethernet IP after DHCP", "link may be down or no DHCP server", "Try another cable/port/switch", "Or finish BrightSign network setup"])
    while true
      sleep(60000)
    end while
  endif

  ShowLines(status, ["IP: " + ip, "Loading signage...", "", ""])
  sleep(2000)

  config = {
    url: url
    javascript_enabled: true
    insecure_https_enabled: true
  }
  html = CreateObject("roHtmlWidget", rect, config)
  html.SetPort(msgPort)
  html.Show()
  WriteAsciiFile("signage-log.txt", "show" + chr(10))

  while true
    msg = wait(0, msgPort)
    if type(msg) = "roHtmlWidgetEvent" then
      data = msg.GetData()
      if type(data) = "roAssociativeArray" and type(data.reason) = "roString" then
        line = data.reason
        if type(data.message) = "roString" then line = line + ": " + data.message
        WriteAsciiFile("signage-log.txt", line + chr(10))
        if data.reason = "load-finished" then
          status.Hide()
        else if data.reason = "load-error" then
          err = "unknown"
          if type(data.message) = "roString" then err = data.message
          ShowLines(status, ["Load error", err, "IP: " + ip, ""])
        endif
      endif
    endif
  end while
End Sub

Sub ShowLines(status as Object, lines as Object)
  status.Clear()
  i = 0
  while i < lines.Count()
    status.PushString(lines[i])
    i = i + 1
  end while
  status.Show()
End Sub

Function BoolStr(v as Dynamic) as String
  if type(v) = "Boolean" then
    if v then return "true"
    return "false"
  endif
  return "?"
End Function

Function GetEthInfo() as Object
  out = { ip: "", link: false, dhcp: false }
  nc = CreateObject("roNetworkConfiguration", "eth0")
  if type(nc) <> "roNetworkConfiguration" then return out
  cfg = nc.GetCurrentConfig()
  if type(cfg) <> "roAssociativeArray" then return out
  if type(cfg.link) = "Boolean" then out.link = cfg.link
  if type(cfg.dhcp) = "Boolean" then out.dhcp = cfg.dhcp
  if type(cfg.ip4_address) = "roString" then
    if cfg.ip4_address <> "" and cfg.ip4_address <> "0.0.0.0" then
      out.ip = cfg.ip4_address
    endif
  endif
  return out
End Function
