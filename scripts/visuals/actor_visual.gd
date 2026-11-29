extends Node3D
## Animated authored GLB. Physics and damage stay on the parent CharacterBody3D.
const TOON = preload("res://assets/shaders/actor_toon.gdshader")
const OUTLINE = preload("res://assets/shaders/actor_ink.gdshader")
var _model: Node3D
var _anim: AnimationPlayer
var _gender: String = "Masculino"
var _palette: int = 0
var _class: String = "Guerreiro"
var _archetype: String = ""
var _biome: int = 0
var _locked_until: float = 0.0
var _dead: bool = false
var _movement: float = 0.0
var _grounded: bool = true
var _loaded_path: String = ""
var _materials: Array[Dictionary] = []
var _climbing_visual: bool = false

func _ready() -> void:
 _reload_model()

func set_class(value: String) -> void:
 _class = value
 if is_inside_tree():
  _update_equipment()

func set_appearance(gender: String,palette: int) -> void:
 var changed: bool = gender != _gender
 _gender = gender
 _palette = clampi(palette,0,2)
 if is_inside_tree():
  if changed: _reload_model()
  else: _apply_materials()

func set_archetype(value: String,biome: int = 0) -> void:
 _archetype = value
 _biome = biome
 _palette = 2 if value in ["architect","guardian","archer"] else 1
 match value:
  "archer": _class = "Arqueiro"
  "veteran": _class = "Tanque"
  "architect": _class = "Bruxo"
  _: _class = "Guerreiro"
 if is_inside_tree():
  _reload_model()

func _model_path() -> String:
 if not _archetype.is_empty():
  var enemy_path: String = "res://assets/models/enemy_"+_archetype+".glb"
  if ResourceLoader.exists(enemy_path):
   return enemy_path
 var sex: String = "elfa" if _gender == "Feminino" else "elfo"
 var animated: String = "res://assets/models/"+sex+"_eclipse_animated.glb"
 if ResourceLoader.exists(animated):
  return animated
 var equipped: String = "res://assets/models/"+sex+"_eclipse_equipped.glb"
 if ResourceLoader.exists(equipped):
  return equipped
 return "res://assets/models/"+sex+"_eclipse.glb"

func _reload_model() -> void:
 var path: String = _model_path()
 if _model and is_instance_valid(_model) and path == _loaded_path:
  _apply_materials()
  _update_equipment()
  return
 if _model and is_instance_valid(_model):
  remove_child(_model)
  _model.queue_free()
 _model = null
 _anim = null
 _loaded_path = ""
 _materials.clear()
 # A replacement rig starts in a neutral state. In particular, a previous
 # death's infinite lock or a stopped ladder loop must not affect this model.
 _locked_until = 0.0
 _dead = false
 _climbing_visual = false
 if not ResourceLoader.exists(path):
  return
 var scene: PackedScene = load(path)
 _model = scene.instantiate()
 add_child(_model)
 _loaded_path = path
 for item in _model.find_children("*","AnimationPlayer",true,false):
  _anim = item
  break
 if _anim:
  for clip in _anim.get_animation_list():
   if str(clip).get_slice("/",str(clip).get_slice_count("/")-1) in ["idle","run","block","ladder"]:
    _anim.get_animation(clip).loop_mode = Animation.LOOP_LINEAR
  _anim.play(_clip("idle"))
 for item in _model.find_children("*","MeshInstance3D",true,false):
  var mesh_instance: MeshInstance3D = item
  for surface in mesh_instance.mesh.get_surface_count():
   var original: Material = mesh_instance.mesh.surface_get_material(surface)
   var base := Color(0.18,0.25,0.30)
   if original is BaseMaterial3D:
    base = original.albedo_color
   var mat := ShaderMaterial.new()
   mat.shader = TOON
   var ink := ShaderMaterial.new()
   ink.shader = OUTLINE
   mat.next_pass = ink
   mesh_instance.set_surface_override_material(surface,mat)
   _materials.append({"material":mat,"name":original.resource_name if original else "","base":base})
 _apply_materials()
 _update_equipment()
 _dead = false

func _apply_materials() -> void:
 var pal: Dictionary = Globals.palettes_data[_palette]
 for item in _materials:
  var mat: ShaderMaterial = item["material"]
  var key: String = str(item["name"]).to_lower()
  var color: Color = item["base"]
  if "cloth_primary" in key: color = pal["cloth"]
  elif "cloth_lining" in key: color = pal["cloth"].lightened(0.12)
  elif "hair" in key:
   color = pal["hair"]
   if "shadow" in key: color = color.darkened(0.3)
   elif "highlight" in key: color = color.lightened(0.18)
  elif "armor_obsidian" in key: color = pal["metal"]
  elif "armor_faceted" in key: color = pal["metal"].lightened(0.15)
  elif "engraving" in key or "buckle" in key: color = pal["trim"]
  elif "rune" in key: color = pal["rune"]
  if not _archetype.is_empty() and "skin" in key:
   color = Color("928398") if _archetype != "sentinel" else Color("948780")
  mat.set_shader_parameter("base_color",color)
  mat.set_shader_parameter("emission_color",pal["rune"] if "rune" in key else Color.BLACK)
  mat.set_shader_parameter("emission_strength",0.7 if "rune" in key else 0.0)

func _update_equipment() -> void:
 if not _model:
  return
 # Equipment meshes exported with the same skin share the hand animation.
 var desired: Array[String] = []
 match _class:
  "Tanque": desired = ["mace","shield"]
  "Arqueiro": desired = ["bow"]
  "Mago": desired = ["staff"]
  "Bruxo": desired = ["book","grimoire","chain"]
  "Demônio": desired = ["claw"]
  _: desired = ["sword"]
 var has_desired: bool = false
 for item in _model.find_children("*","MeshInstance3D",true,false):
  var key: String = str(item.name).to_lower()
  if "weapon_" in key or "equipment_" in key:
   item.visible = false
   if _climbing_visual:
    continue
   for word in desired:
    if word in key:
     item.visible = true
     has_desired = true
 # Keep a visible weapon when loading an older pilot without this equipment.
 if not has_desired and not _climbing_visual:
  for item in _model.find_children("*","MeshInstance3D",true,false):
   if "weapon_sword" in str(item.name).to_lower():
    item.visible = true

func _clip(short_name: String) -> StringName:
 if not _anim: return &""
 if _anim.has_animation(short_name): return StringName(short_name)
 for name in _anim.get_animation_list():
  if str(name).ends_with(short_name): return name
 return &""

func play_action(action: String) -> void:
 if not _anim: return
 var short_name: String = action
 var speed: float = 1.0
 var offset: float = 0.0
 match action:
  "attack","attack_1","combo_1":
   short_name = "attack_01"
   speed = 2.0
  "attack_2","attack_02","combo_2":
   short_name = "attack_02"
   speed = 2.5
   offset = 0.22
  "attack_3","attack_03","combo_3":
   short_name = "attack_03"
   speed = 2.5
   offset = 0.425
  "power":
   short_name = "bow_shot" if _class == "Arqueiro" else ("cast" if _class in ["Mago","Bruxo"] else "attack_03")
   speed = 2.5
   offset = 0.367 if short_name == "bow_shot" else 0.2
  "fury","ultimate","heal":
   short_name = "cast"
   speed = 2.0
  "parry": speed = 2.5
  "plunge":
   speed = 2.0
   offset = 0.3
  "climb": short_name = "ladder"
  "double_jump": short_name = "jump"
  "windup": short_name = "block"
  "hurt","damage": short_name = "hit"
  "land": short_name = "idle"
  "death","die":
   short_name = "death"
   _dead = true
  "revive","reset":
   _dead = false
   short_name = "idle"
 if action.begins_with("attack_") or action.begins_with("combo_") or action == "attack":
  if _class in ["Arqueiro","Mago","Bruxo"]:
   short_name = "bow_shot" if _class == "Arqueiro" else "cast"
   speed = 2.5
   offset = 0.592 if short_name == "bow_shot" else 0.425
  elif _class == "Tanque":
   offset = maxf(0.0,offset-0.175)
  elif _class == "Demônio":
   speed *= 1.4
 if _dead and short_name != "death": return
 var clip: StringName = _clip(short_name)
 if clip == &"":
  # Older enemy rigs have no defensive clip. Keep a neutral warning pose
  # instead of showing an attack before the gameplay attack actually lands.
  clip = _clip("attack_01" if short_name in ["attack_02","attack_03","cast","bow_shot","parry","plunge"] else "idle")
  offset = 0.0
 if clip == &"": return
 var climbing: bool = short_name == "ladder"
 if climbing != _climbing_visual:
  _climbing_visual = climbing
  _update_equipment()
 if climbing:
  var actor := get_parent() as CharacterBody3D
  speed = clampf(absf(actor.velocity.y)/2.8,0.0,1.5) if actor else 1.0
 if short_name in ["block","ladder"] and _anim.current_animation == clip:
  _anim.speed_scale = speed
  _locked_until = 0.0
  return
 _anim.speed_scale = 1.0
 _anim.play(clip,0.045,1.0 if short_name in ["block","ladder"] else speed)
 if short_name in ["block","ladder"]: _anim.speed_scale = speed
 if offset > 0.0: _anim.seek(offset,true)
 var duration: float = (_anim.get_animation(clip).length-offset)/maxf(speed,0.01)
 _locked_until = Time.get_ticks_msec()/1000.0+minf(duration,0.65)
 if short_name in ["block","ladder"]: _locked_until = 0.0
 if short_name == "death": _locked_until = INF

func set_locomotion(speed: float,on_floor: bool) -> void:
 _movement = speed
 _grounded = on_floor
 if not _anim or _dead:
  return
 var actor := get_parent()
 if actor and actor.get("is_climbing") == true:
  play_action("climb")
  return
 if Time.get_ticks_msec()/1000.0 < _locked_until:
  return
 if _climbing_visual:
  _climbing_visual = false
  _update_equipment()
 if actor and actor.has_method("set_blocking") and actor.get("is_blocking") == true:
  play_action("block")
  return
 if actor and actor.get("state") == "windup":
  play_action("windup")
  return
 var clip: StringName = _clip("jump" if not on_floor else ("run" if speed > 0.25 else "idle"))
 if clip != &"" and _anim.current_animation != clip:
  _anim.speed_scale = 1.0
  _anim.play(clip,0.16,clampf(speed/5.0,0.7,1.6) if speed > 0.25 else 1.0)
