extends Node
## Permanent profile and temporary run are saved separately.
signal profile_changed
signal run_changed
signal persistence_error(message: String)

const SAVE_VERSION := 2
const SAVE_PATH := "user://andarilho_profile_v2.json"
const WEB_KEY := "andarilho_fenda_profile_v2"
const UPGRADE_DATA := {
 "vitality":{"name":"Vigor da Fenda","description":"+10 de vida máxima por nível.","base_cost":60,"max_level":5},
 "force":{"name":"Memória de Combate","description":"+6% de dano e poder por nível.","base_cost":80,"max_level":5},
 "flask":{"name":"Frasco Rúnico","description":"+1 carga de cura por incursão.","base_cost":150,"max_level":2}
}
const AMULET_DATA := {
 "vigor":{"name":"Coração de Obsidiana","description":"+15 de vida máxima.","cost":0,"slots":1},
 "fang":{"name":"Presa do Exilado","description":"+8% de dano físico.","cost":0,"slots":1},
 "catalyst":{"name":"Lente Astral","description":"+12% de poder mágico.","cost":180,"slots":1},
 "ward":{"name":"Selo do Vigia","description":"Reduz o dano recebido em 8%.","cost":220,"slots":1},
 "stride":{"name":"Passo da Sombra","description":"+8% de velocidade.","cost":160,"slots":1},
 "chalice":{"name":"Cálice do Eco","description":"+25 de reserva da Sombra Guia.","cost":200,"slots":1}
}
const BLESSING_DATA := {
 "explosive_dash":{"name":"Rastro de Ruptura","description":"O final do dash provoca uma explosão rúnica."},
 "ricochet":{"name":"Eco Perfurante","description":"Projéteis saltam para um segundo alvo próximo."},
 "parry_lightning":{"name":"Julgamento Celeste","description":"Um parry perfeito lança um raio contra o agressor."},
 "shadow_bleed":{"name":"Ferida Sombria","description":"Golpes aplicam sangramento enquanto a Sombra Guia está invocada."},
 "lifesteal":{"name":"Pacto Rubro","description":"Uma fração do dano recupera sua vida."},
 "double_cast":{"name":"Convergência","description":"Poderes se repetem após um breve intervalo, com 60% da força."},
 "vigor":{"name":"Pele de Pedra","description":"+20 de vida máxima nesta incursão."},
 "fury_flow":{"name":"Ímpeto Ancestral","description":"Golpes e aparos geram mais fúria."},
 "fleetfoot":{"name":"Dança do Vento","description":"+12% de velocidade nesta incursão."},
 "arcane_reach":{"name":"Horizonte Astral","description":"+25% de alcance dos poderes."},
 "shield_echo":{"name":"Memória do Escudo","description":"Bloqueios absorvem mais dano e retaliam contra o agressor."},
 "frost_bite":{"name":"Inverno Interior","description":"Os golpes retardam os inimigos."}
}
var selected_class: String = "Guerreiro"
var selected_gender: String = "Masculino"
var selected_palette: int = 0
var last_save_ok: bool = true
var classes_data: Dictionary = {
 "Guerreiro":{"hp":110.0,"damage":26.0,"power":38.0,"speed_mult":1.0,"weapon":"Espada Larga Rúnica"},
 "Tanque":{"hp":175.0,"damage":22.0,"power":40.0,"speed_mult":0.85,"weapon":"Escudo-Torre e Maça"},
 "Arqueiro":{"hp":90.0,"damage":22.0,"power":34.0,"speed_mult":1.18,"weapon":"Arco Élfico de Energia"},
 "Mago":{"hp":85.0,"damage":18.0,"power":46.0,"speed_mult":0.96,"weapon":"Cajado Astral"},
 "Bruxo":{"hp":95.0,"damage":20.0,"power":42.0,"speed_mult":0.98,"weapon":"Grimório e Correntes"},
 "Demônio":{"hp":130.0,"damage":32.0,"power":50.0,"speed_mult":1.10,"weapon":"Garras Sombrias"}
}
var palettes_data: Array[Dictionary] = [
 {"name":"Eclipse da Fenda","cloth":Color("12263a"),"hair":Color("d8e4ea"),"rune":Color("5eead4"),"metal":Color("17212d"),"trim":Color("548c97")},
 {"name":"Sangue Lunar","cloth":Color("7f1d1d"),"hair":Color("101319"),"rune":Color("f59e0b"),"metal":Color("25252d"),"trim":Color("b49459")},
 {"name":"Crepúsculo Astral","cloth":Color("4c1d95"),"hair":Color("cab7e7"),"rune":Color("c084fc"),"metal":Color("39313f"),"trim":Color("94734d")}
]
var profile: Dictionary = {}
var run: Dictionary = {}
var _autosave_timer: float = 0.0

func _ready() -> void:
 process_mode = Node.PROCESS_MODE_ALWAYS
 profile = _default_profile()
 run = _default_run()
 for c in classes_data:
  classes_data[c]["color"] = Color("12263a")
  classes_data[c]["shadow_color"] = Color("1b4965")
 ensure_input_actions()
 _load_profile()
 _apply_audio()

func _process(delta: float) -> void:
 if bool(run.get("active",false)) and not get_tree().paused:
  profile["total_active_seconds"] = float(profile.get("total_active_seconds",0.0)) + delta
 _autosave_timer += delta
 if _autosave_timer >= 30.0:
  _autosave_timer = 0.0
  save_profile()

func _notification(what: int) -> void:
 if what == NOTIFICATION_WM_CLOSE_REQUEST or what == NOTIFICATION_APPLICATION_FOCUS_OUT:
  if not profile.is_empty():
   save_profile()

func _default_profile() -> Dictionary:
 return {"version":SAVE_VERSION,"essence":0,"upgrades":{"vitality":0,"force":0,"flask":0},"unlocked_amulets":["vigor","fang"],"equipped_amulets":["vigor"],"clears":0,"corruption_unlocked":0,"corruption":0,"best_biome":0,"runs":0,"total_active_seconds":0.0,"audio":{"music":0.45,"sfx":0.75,"muted":false},"selected_class":"Guerreiro","selected_gender":"Masculino","selected_palette":0}

func _default_run() -> Dictionary:
 return {"active":false,"biome":0,"essence":0,"blessings":[],"architect":false,"checkpoint":{},"corruption":0}

func ensure_input_actions() -> void:
 var keys: Dictionary = {
  "move_forward":[KEY_W,KEY_UP],"move_back":[KEY_S,KEY_DOWN],"move_backward":[KEY_S,KEY_DOWN],
  "move_left":[KEY_A,KEY_LEFT],"move_right":[KEY_D,KEY_RIGHT],"jump":[KEY_SPACE],
  "dash":[KEY_SHIFT],"drift":[KEY_SHIFT],"attack":[KEY_J],"parry":[KEY_K],"power":[KEY_E],
  "ultimate":[KEY_R],"heal":[KEY_Q],"shadow":[KEY_C],"menu":[KEY_TAB,KEY_ESCAPE],
  "interact":[KEY_F],"camera_reset":[KEY_V]
 }
 for action in keys:
  if not InputMap.has_action(action):
   InputMap.add_action(action,0.18)
  InputMap.action_erase_events(action)
  InputMap.action_set_deadzone(action,0.18)
  for code in keys[action]:
   var ev := InputEventKey.new()
   ev.physical_keycode = int(code)
   InputMap.action_add_event(action,ev)
 var buttons: Dictionary = {"jump":JOY_BUTTON_A,"dash":JOY_BUTTON_B,"attack":JOY_BUTTON_X,"parry":JOY_BUTTON_LEFT_SHOULDER,"power":JOY_BUTTON_Y,"heal":JOY_BUTTON_RIGHT_SHOULDER,"shadow":JOY_BUTTON_DPAD_DOWN,"menu":JOY_BUTTON_START,"interact":JOY_BUTTON_DPAD_UP,"camera_reset":JOY_BUTTON_RIGHT_STICK}
 for action in buttons:
  var ev := InputEventJoypadButton.new()
  ev.device = -1
  ev.button_index = int(buttons[action])
  InputMap.action_add_event(action,ev)
 for action in ["attack","parry"]:
  var ev := InputEventMouseButton.new()
  ev.button_index = MOUSE_BUTTON_LEFT if action == "attack" else MOUSE_BUTTON_RIGHT
  InputMap.action_add_event(action,ev)
 var axes: Dictionary = {"move_left":[JOY_AXIS_LEFT_X,-1.0],"move_right":[JOY_AXIS_LEFT_X,1.0],"move_forward":[JOY_AXIS_LEFT_Y,-1.0],"move_back":[JOY_AXIS_LEFT_Y,1.0],"ultimate":[JOY_AXIS_TRIGGER_RIGHT,1.0]}
 for action in axes:
  var ev := InputEventJoypadMotion.new()
  ev.device = -1
  ev.axis = int(axes[action][0])
  ev.axis_value = float(axes[action][1])
  InputMap.action_add_event(action,ev)
 var aliases: Dictionary = {"block":"parry","fury":"ultimate","potion":"heal"}
 for alias in aliases:
  if not InputMap.has_action(alias):
   InputMap.add_action(alias,0.18)
  InputMap.action_erase_events(alias)
  for ev in InputMap.action_get_events(aliases[alias]):
   InputMap.action_add_event(alias,ev.duplicate())
 var look_axes: Dictionary = {"look_left":[JOY_AXIS_RIGHT_X,-1.0],"look_right":[JOY_AXIS_RIGHT_X,1.0],"look_up":[JOY_AXIS_RIGHT_Y,-1.0],"look_down":[JOY_AXIS_RIGHT_Y,1.0]}
 for action in look_axes:
  if not InputMap.has_action(action):
   InputMap.add_action(action,0.18)
  InputMap.action_erase_events(action)
  var ev := InputEventJoypadMotion.new()
  ev.device = -1
  ev.axis = int(look_axes[action][0])
  ev.axis_value = float(look_axes[action][1])
  InputMap.action_add_event(action,ev)
 if not InputMap.has_action("camera_orbit"):
  InputMap.add_action("camera_orbit")
 InputMap.action_erase_events("camera_orbit")
 var orbit_event := InputEventMouseButton.new()
 orbit_event.button_index = MOUSE_BUTTON_MIDDLE
 InputMap.action_add_event("camera_orbit",orbit_event)
 for action in ["ui_accept","ui_cancel","ui_up","ui_down","ui_left","ui_right"]:
  if InputMap.has_action(action):
   InputMap.action_set_deadzone(action,0.18)

func get_class_data(c_name: String = "") -> Dictionary:
 return classes_data.get(c_name if not c_name.is_empty() else selected_class,classes_data["Guerreiro"]).duplicate(true)

func get_palette() -> Dictionary:
 return palettes_data[clampi(selected_palette,0,2)]

func select_appearance(c_name: String,gender: String,palette: int) -> bool:
 if bool(run.get("active",false)) or not classes_data.has(c_name):
  return false
 selected_class = c_name
 selected_gender = "Feminino" if gender == "Feminino" else "Masculino"
 selected_palette = clampi(palette,0,2)
 save_profile()
 profile_changed.emit()
 return true

func get_player_modifiers() -> Dictionary:
 var up: Dictionary = profile.get("upgrades",{})
 var eq: Array = profile.get("equipped_amulets",[])
 return {
  "hp_bonus":10.0*int(up.get("vitality",0))+(15.0 if "vigor" in eq else 0.0),
  "damage_mult":1.0+0.06*int(up.get("force",0))+(0.08 if "fang" in eq else 0.0),
  "power_mult":1.0+0.06*int(up.get("force",0))+(0.12 if "catalyst" in eq else 0.0),
  "speed_mult":1.08 if "stride" in eq else 1.0,"flask_bonus":int(up.get("flask",0)),
  "damage_taken_mult":0.92 if "ward" in eq else 1.0,
  "shadow_capacity_bonus":25.0 if "chalice" in eq else 0.0,"fury_mult":1.0
 }

func begin_run(corruption: int = 0) -> void:
 run = _default_run()
 run["active"] = true
 run["corruption"] = clampi(corruption,0,int(profile.get("corruption_unlocked",0)))
 profile["runs"] = int(profile.get("runs",0))+1
 profile["corruption"] = run["corruption"]
 save_profile()
 run_changed.emit()

func end_run(victory: bool) -> void:
 if not bool(run.get("active",false)):
  return
 var banked: int = int(run.get("essence",0)) if victory else int(floor(float(run.get("essence",0))*0.6))
 profile["essence"] = int(profile.get("essence",0))+banked
 profile["best_biome"] = maxi(int(profile.get("best_biome",0)),int(run.get("biome",0)))
 if victory:
  profile["clears"] = int(profile.get("clears",0))+1
  profile["corruption_unlocked"] = mini(5,maxi(int(profile.get("corruption_unlocked",0)),int(run.get("corruption",0))+1))
 run = _default_run()
 save_profile()
 profile_changed.emit()
 run_changed.emit()

func add_essence(amount: int) -> void:
 if bool(run.get("active",false)):
  run["essence"] = maxi(0,int(run.get("essence",0))+amount)
  run_changed.emit()
 else:
  profile["essence"] = maxi(0,int(profile.get("essence",0))+amount)
  profile_changed.emit()
 save_profile()

func add_blessing(id: String) -> bool:
 if not BLESSING_DATA.has(id) or has_blessing(id):
  return false
 var blessings: Array = run.get("blessings",[])
 blessings.append(id)
 run["blessings"] = blessings
 save_profile()
 run_changed.emit()
 return true

func has_blessing(id: String) -> bool:
 return id in run.get("blessings",[])

func upgrade_cost(id: String) -> int:
 if not UPGRADE_DATA.has(id):
  return -1
 var level: int = int(profile.get("upgrades",{}).get(id,0))
 if level >= int(UPGRADE_DATA[id]["max_level"]):
  return -1
 return int(UPGRADE_DATA[id]["base_cost"])*(level+1)

func buy_upgrade(id: String) -> bool:
 var cost: int = upgrade_cost(id)
 if bool(run.get("active",false)) or cost < 0 or int(profile.get("essence",0)) < cost:
  return false
 profile["essence"] = int(profile["essence"])-cost
 profile["upgrades"][id] = int(profile["upgrades"].get(id,0))+1
 save_profile()
 profile_changed.emit()
 return true

func amulet_slots() -> int:
 return 3 if int(profile.get("clears",0)) > 0 else 2

func buy_amulet(id: String) -> bool:
 if bool(run.get("active",false)) or not AMULET_DATA.has(id):
  return false
 var unlocked: Array = profile.get("unlocked_amulets",[])
 if id in unlocked:
  return true
 var cost: int = int(AMULET_DATA[id]["cost"])
 if int(profile.get("essence",0)) < cost:
  return false
 profile["essence"] = int(profile["essence"])-cost
 unlocked.append(id)
 profile["unlocked_amulets"] = unlocked
 save_profile()
 profile_changed.emit()
 return true

func equip_amulet(id: String) -> bool:
 if bool(run.get("active",false)) or not id in profile.get("unlocked_amulets",[]):
  return false
 var eq: Array = profile.get("equipped_amulets",[])
 if id in eq:
  return true
 if eq.size() >= amulet_slots():
  return false
 eq.append(id)
 profile["equipped_amulets"] = eq
 save_profile()
 profile_changed.emit()
 return true

func toggle_amulet(id: String) -> bool:
 if bool(run.get("active",false)):
  return false
 var eq: Array = profile.get("equipped_amulets",[])
 if id in eq:
  eq.erase(id)
  profile["equipped_amulets"] = eq
  save_profile()
  profile_changed.emit()
  return true
 return equip_amulet(id)

func set_corruption(level: int) -> void:
 if not bool(run.get("active",false)):
  profile["corruption"] = clampi(level,0,int(profile.get("corruption_unlocked",0)))
  save_profile()

func set_audio(channel: String,value) -> void:
 if channel == "muted":
  profile["audio"][channel] = bool(value)
 elif channel in ["music","sfx"]:
  profile["audio"][channel] = clampf(float(value),0.0,1.0)
 else:
  return
 _apply_audio()
 save_profile()
 profile_changed.emit()

func _apply_audio() -> void:
 for bus_name in ["Music","SFX"]:
  if AudioServer.get_bus_index(bus_name) < 0:
   AudioServer.add_bus()
   AudioServer.set_bus_name(AudioServer.bus_count-1,bus_name)
   AudioServer.set_bus_send(AudioServer.bus_count-1,"Master")
 var settings: Dictionary = profile.get("audio",{})
 AudioServer.set_bus_mute(AudioServer.get_bus_index("Master"),bool(settings.get("muted",false)))
 AudioServer.set_bus_volume_db(AudioServer.get_bus_index("Music"),linear_to_db(maxf(0.0001,float(settings.get("music",0.45)))))
 AudioServer.set_bus_volume_db(AudioServer.get_bus_index("SFX"),linear_to_db(maxf(0.0001,float(settings.get("sfx",0.75)))))

func save_run_checkpoint(data: Dictionary) -> void:
 if not bool(run.get("active",false)):
  return
 run["checkpoint"] = data.duplicate(true)
 if data.has("biome"):
  run["biome"] = int(data["biome"])
 save_profile()

func get_resume_checkpoint() -> Dictionary:
 return run.get("checkpoint",{}).duplicate(true) if bool(run.get("active",false)) else {}

func save_profile() -> bool:
 profile["version"] = SAVE_VERSION
 profile["selected_class"] = selected_class
 profile["selected_gender"] = selected_gender
 profile["selected_palette"] = selected_palette
 var json_text: String = JSON.stringify({"version":SAVE_VERSION,"profile":profile,"run":run})
 last_save_ok = not _decode_save(json_text).is_empty()
 if last_save_ok and OS.has_feature("web"):
  var result = JavaScriptBridge.eval("(() => { try { localStorage.setItem("+JSON.stringify(WEB_KEY)+","+JSON.stringify(json_text)+"); return true; } catch (_) { return false; } })()",true)
  last_save_ok = result == true
 elif last_save_ok:
  last_save_ok = _save_native(json_text)
 if not last_save_ok:
  persistence_error.emit("Não foi possível salvar. Confira o armazenamento permitido pelo navegador." if OS.has_feature("web") else "Não foi possível salvar com segurança. Confira o espaço e as permissões de armazenamento.")
 return last_save_ok

func _save_native(json_text: String) -> bool:
 var temporary: String = SAVE_PATH+".tmp"
 var backup_temporary: String = SAVE_PATH+".backup.tmp"
 var file := FileAccess.open(temporary,FileAccess.WRITE)
 if file == null:
  return false
 file.store_string(json_text)
 file.flush()
 var write_ok: bool = file.get_error() == OK
 file.close()
 if not write_ok or _decode_save(FileAccess.get_file_as_string(temporary)).is_empty():
  DirAccess.remove_absolute(temporary)
  return false
 # A recovered backup must never be replaced by the corrupt primary that
 # caused recovery. Stage a verified primary before replacing the backup.
 if FileAccess.file_exists(SAVE_PATH) and not _decode_save(FileAccess.get_file_as_string(SAVE_PATH)).is_empty():
  var copy_error: Error = DirAccess.copy_absolute(SAVE_PATH,backup_temporary)
  if copy_error != OK or _decode_save(FileAccess.get_file_as_string(backup_temporary)).is_empty():
   if FileAccess.file_exists(backup_temporary):
    DirAccess.remove_absolute(backup_temporary)
   DirAccess.remove_absolute(temporary)
   return false
  if DirAccess.rename_absolute(backup_temporary,SAVE_PATH+".backup") != OK:
   DirAccess.remove_absolute(backup_temporary)
   DirAccess.remove_absolute(temporary)
   return false
 if DirAccess.rename_absolute(temporary,SAVE_PATH) != OK:
  DirAccess.remove_absolute(temporary)
  return false
 return true

func _decode_save(raw: String) -> Dictionary:
 if raw.is_empty():
  return {}
 var parser := JSON.new()
 if parser.parse(raw) != OK:
  return {}
 var decoded = parser.data
 if not decoded is Dictionary or not _save_shape_matches(decoded,{"version":SAVE_VERSION,"profile":_default_profile(),"run":_default_run()}):
  return {}
 if int(decoded["version"]) != SAVE_VERSION or int(decoded["profile"]["version"]) != SAVE_VERSION:
  return {}
 for values in [decoded["profile"]["unlocked_amulets"],decoded["profile"]["equipped_amulets"],decoded["run"]["blessings"]]:
  for id in values:
   if not id is String:
    return {}
 return decoded

func _save_shape_matches(value: Variant, expected: Variant) -> bool:
 if expected is int or expected is float:
  if not (value is int or value is float) or not is_finite(float(value)):
   return false
  return not expected is int or float(value) == floor(float(value))
 if expected is Dictionary:
  if not value is Dictionary:
   return false
  for key in expected:
   if not value.has(key) or not _save_shape_matches(value[key],expected[key]):
    return false
  return true
 if expected is Array:
  return value is Array
 return typeof(value) == typeof(expected)

func _load_profile() -> void:
 var raw: String = ""
 if OS.has_feature("web"):
  var result = JavaScriptBridge.eval("(() => { try { return localStorage.getItem("+JSON.stringify(WEB_KEY)+") || ''; } catch (_) { return ''; } })()",true)
  if result is String:
   raw = result
 elif FileAccess.file_exists(SAVE_PATH):
  raw = FileAccess.get_file_as_string(SAVE_PATH)
 var decoded: Dictionary = _decode_save(raw)
 if decoded.is_empty() and not OS.has_feature("web") and FileAccess.file_exists(SAVE_PATH+".backup"):
  decoded = _decode_save(FileAccess.get_file_as_string(SAVE_PATH+".backup"))
 if decoded.is_empty():
  return
 var saved = decoded.get("profile",{})
 if saved is Dictionary:
  for key in profile:
   if saved.has(key) and typeof(saved[key]) == typeof(profile[key]):
    profile[key] = saved[key]
  for key in ["essence","clears","corruption_unlocked","corruption","best_biome","runs","selected_palette"]:
   profile[key] = maxi(0,int(saved.get(key,profile[key])))
  for id in UPGRADE_DATA:
   profile["upgrades"][id] = clampi(int(profile.get("upgrades",{}).get(id,0)),0,int(UPGRADE_DATA[id]["max_level"]))
  profile["corruption_unlocked"] = clampi(int(profile["corruption_unlocked"]),0,5)
  profile["corruption"] = clampi(int(profile["corruption"]),0,int(profile["corruption_unlocked"]))
  var unlocked: Array = []
  for id in profile.get("unlocked_amulets",[]):
   if AMULET_DATA.has(id) and not id in unlocked:
    unlocked.append(id)
  profile["unlocked_amulets"] = unlocked
  var equipped: Array = []
  for id in profile.get("equipped_amulets",[]):
   if id in unlocked and not id in equipped and equipped.size() < amulet_slots():
    equipped.append(id)
  profile["equipped_amulets"] = equipped
 var saved_run = decoded.get("run",{})
 if saved_run is Dictionary:
  for key in run:
   if saved_run.has(key):
    run[key] = saved_run[key]
  if not run.get("blessings") is Array or not run.get("checkpoint") is Dictionary:
   run = _default_run()
 selected_class = str(profile.get("selected_class","Guerreiro"))
 if not classes_data.has(selected_class):
  selected_class = "Guerreiro"
 selected_gender = "Feminino" if profile.get("selected_gender") == "Feminino" else "Masculino"
 selected_palette = clampi(int(profile.get("selected_palette",0)),0,2)
