/**
 * Expanded V1 built-in Chinese fitness food catalog, strength & cardio libraries, and preset meal combos.
 */
(function (root) {
  'use strict';

  var FOOD_CATEGORIES = ['全部', '主食', '肉蛋奶', '蔬果', '豆制品', '坚果油脂', '补剂饮品', '快餐外卖', '自定义'];

  var BUILTIN_FOODS = [
    // 主食
    { id: 'food-rice-cooked', name: '白米饭（熟）', category: '主食', kcalPer100g: 116, proteinPer100g: 2.6, carbsPer100g: 25.9, fatPer100g: 0.3, unitName: '小碗', unitGrams: 150 },
    { id: 'food-brown-rice-cooked', name: '糙米/杂粮饭（熟）', category: '主食', kcalPer100g: 112, proteinPer100g: 2.8, carbsPer100g: 23.5, fatPer100g: 0.9, unitName: '小碗', unitGrams: 150 },
    { id: 'food-oats-raw', name: '即食燕麦片（干）', category: '主食', kcalPer100g: 377, proteinPer100g: 13.5, carbsPer100g: 66.2, fatPer100g: 6.7, unitName: '勺', unitGrams: 40 },
    { id: 'food-sweet-potato', name: '蒸红薯/地瓜（熟）', category: '主食', kcalPer100g: 90, proteinPer100g: 1.6, carbsPer100g: 20.7, fatPer100g: 0.2, unitName: '中等个', unitGrams: 180 },
    { id: 'food-purple-potato', name: '蒸紫薯（熟）', category: '主食', kcalPer100g: 82, proteinPer100g: 1.5, carbsPer100g: 18.8, fatPer100g: 0.2, unitName: '个', unitGrams: 150 },
    { id: 'food-potato-steamed', name: '蒸土豆（熟）', category: '主食', kcalPer100g: 81, proteinPer100g: 2.0, carbsPer100g: 17.8, fatPer100g: 0.1, unitName: '个', unitGrams: 150 },
    { id: 'food-corn', name: '水煮甜玉米（熟）', category: '主食', kcalPer100g: 106, proteinPer100g: 3.3, carbsPer100g: 21.0, fatPer100g: 1.2, unitName: '根', unitGrams: 200 },
    { id: 'food-wholewheat-bread', name: '全麦吐司（熟）', category: '主食', kcalPer100g: 246, proteinPer100g: 9.5, carbsPer100g: 44.0, fatPer100g: 3.4, unitName: '片', unitGrams: 40 },
    { id: 'food-bagel', name: '原味贝果（熟）', category: '主食', kcalPer100g: 257, proteinPer100g: 10.0, carbsPer100g: 50.5, fatPer100g: 1.6, unitName: '个', unitGrams: 95 },
    { id: 'food-mantou', name: '白面馒头（熟）', category: '主食', kcalPer100g: 223, proteinPer100g: 7.0, carbsPer100g: 47.0, fatPer100g: 1.1, unitName: '个', unitGrams: 100 },
    { id: 'food-soba-cooked', name: '荞麦面（熟）', category: '主食', kcalPer100g: 110, proteinPer100g: 5.0, carbsPer100g: 21.5, fatPer100g: 0.4, unitName: '碗', unitGrams: 200 },
    { id: 'food-pasta-raw', name: '意大利面（干）', category: '主食', kcalPer100g: 356, proteinPer100g: 12.5, carbsPer100g: 72.0, fatPer100g: 1.5, unitName: '份', unitGrams: 80 },
    { id: 'food-noodles-cooked', name: '挂面/阳春面（熟）', category: '主食', kcalPer100g: 112, proteinPer100g: 3.6, carbsPer100g: 23.8, fatPer100g: 0.4, unitName: '碗', unitGrams: 220 },
    { id: 'food-quinoa-cooked', name: '三色藜麦（熟）', category: '主食', kcalPer100g: 120, proteinPer100g: 4.4, carbsPer100g: 21.3, fatPer100g: 1.9, unitName: '碗', unitGrams: 150 },

    // 肉蛋奶
    { id: 'food-chicken-raw', name: '鸡胸肉（生）', category: '肉蛋奶', kcalPer100g: 118, proteinPer100g: 24.6, carbsPer100g: 0.6, fatPer100g: 1.9, unitName: '块', unitGrams: 150 },
    { id: 'food-chicken-cooked', name: '水煮/煎鸡胸肉（熟）', category: '肉蛋奶', kcalPer100g: 165, proteinPer100g: 31.0, carbsPer100g: 0.0, fatPer100g: 3.6, unitName: '块', unitGrams: 150 },
    { id: 'food-chicken-thigh', name: '去皮鸡腿肉（熟）', category: '肉蛋奶', kcalPer100g: 179, proteinPer100g: 25.0, carbsPer100g: 0.0, fatPer100g: 8.2, unitName: '只', unitGrams: 140 },
    { id: 'food-beef-lean-raw', name: '瘦牛腱/牛里脊（生）', category: '肉蛋奶', kcalPer100g: 125, proteinPer100g: 21.3, carbsPer100g: 0.2, fatPer100g: 4.2, unitName: '份', unitGrams: 150 },
    { id: 'food-beef-lean-cooked', name: '卤牛腱/煎瘦牛排（熟）', category: '肉蛋奶', kcalPer100g: 188, proteinPer100g: 29.0, carbsPer100g: 0.0, fatPer100g: 7.5, unitName: '份', unitGrams: 150 },
    { id: 'food-pork-tenderloin', name: '猪里脊肉（熟）', category: '肉蛋奶', kcalPer100g: 168, proteinPer100g: 26.2, carbsPer100g: 0.0, fatPer100g: 6.5, unitName: '份', unitGrams: 150 },
    { id: 'food-egg-boiled', name: '水煮全蛋（熟）', category: '肉蛋奶', kcalPer100g: 144, proteinPer100g: 12.6, carbsPer100g: 1.1, fatPer100g: 9.5, unitName: '个', unitGrams: 50 },
    { id: 'food-egg-white', name: '水煮鸡蛋白（熟）', category: '肉蛋奶', kcalPer100g: 52, proteinPer100g: 11.0, carbsPer100g: 0.7, fatPer100g: 0.2, unitName: '个', unitGrams: 33 },
    { id: 'food-shrimp-cooked', name: '白灼虾仁（熟）', category: '肉蛋奶', kcalPer100g: 99, proteinPer100g: 21.0, carbsPer100g: 0.2, fatPer100g: 1.1, unitName: '份', unitGrams: 120 },
    { id: 'food-basa-fish', name: '清蒸巴沙鱼/龙利鱼（熟）', category: '肉蛋奶', kcalPer100g: 92, proteinPer100g: 17.5, carbsPer100g: 0.0, fatPer100g: 2.2, unitName: '块', unitGrams: 150 },
    { id: 'food-salmon-raw', name: '三文鱼（生）', category: '肉蛋奶', kcalPer100g: 208, proteinPer100g: 20.4, carbsPer100g: 0.0, fatPer100g: 13.4, unitName: '块', unitGrams: 120 },
    { id: 'food-tuna-water', name: '水浸金枪鱼罐头（沥干）', category: '肉蛋奶', kcalPer100g: 116, proteinPer100g: 25.5, carbsPer100g: 0.0, fatPer100g: 0.8, unitName: '罐', unitGrams: 120 },
    { id: 'food-milk-skim', name: '脱脂纯牛奶', category: '肉蛋奶', kcalPer100g: 35, proteinPer100g: 3.4, carbsPer100g: 5.0, fatPer100g: 0.2, unitName: '盒', unitGrams: 250 },
    { id: 'food-milk-whole', name: '全脂纯牛奶', category: '肉蛋奶', kcalPer100g: 62, proteinPer100g: 3.2, carbsPer100g: 4.8, fatPer100g: 3.5, unitName: '盒', unitGrams: 250 },
    { id: 'food-greek-yogurt', name: '无糖希腊酸奶', category: '肉蛋奶', kcalPer100g: 73, proteinPer100g: 9.0, carbsPer100g: 4.0, fatPer100g: 2.2, unitName: '杯', unitGrams: 150 },

    // 蔬果
    { id: 'food-broccoli', name: '水煮西兰花（熟）', category: '蔬果', kcalPer100g: 35, proteinPer100g: 2.4, carbsPer100g: 7.2, fatPer100g: 0.4, unitName: '份', unitGrams: 150 },
    { id: 'food-lettuce', name: '清炒生菜/青菜（熟）', category: '蔬果', kcalPer100g: 42, proteinPer100g: 1.5, carbsPer100g: 3.2, fatPer100g: 2.6, unitName: '份', unitGrams: 150 },
    { id: 'food-spinach', name: '白灼菠菜（熟）', category: '蔬果', kcalPer100g: 28, proteinPer100g: 2.9, carbsPer100g: 3.8, fatPer100g: 0.3, unitName: '份', unitGrams: 150 },
    { id: 'food-cucumber', name: '黄瓜（生）', category: '蔬果', kcalPer100g: 16, proteinPer100g: 0.8, carbsPer100g: 3.2, fatPer100g: 0.2, unitName: '根', unitGrams: 180 },
    { id: 'food-tomato', name: '番茄/西红柿（生）', category: '蔬果', kcalPer100g: 18, proteinPer100g: 0.9, carbsPer100g: 3.9, fatPer100g: 0.2, unitName: '个', unitGrams: 150 },
    { id: 'food-mushroom', name: '清炒口蘑/杏鲍菇（熟）', category: '蔬果', kcalPer100g: 48, proteinPer100g: 3.1, carbsPer100g: 5.5, fatPer100g: 1.8, unitName: '份', unitGrams: 150 },
    { id: 'food-banana', name: '香蕉（去皮生）', category: '蔬果', kcalPer100g: 89, proteinPer100g: 1.1, carbsPer100g: 22.8, fatPer100g: 0.3, unitName: '根', unitGrams: 110 },
    { id: 'food-apple', name: '苹果（生）', category: '蔬果', kcalPer100g: 52, proteinPer100g: 0.3, carbsPer100g: 13.8, fatPer100g: 0.2, unitName: '个', unitGrams: 180 },
    { id: 'food-blueberry', name: '蓝莓（生）', category: '蔬果', kcalPer100g: 57, proteinPer100g: 0.7, carbsPer100g: 14.5, fatPer100g: 0.3, unitName: '盒', unitGrams: 125 },
    { id: 'food-orange', name: '橙子/橘子（去皮生）', category: '蔬果', kcalPer100g: 47, proteinPer100g: 0.9, carbsPer100g: 11.8, fatPer100g: 0.1, unitName: '个', unitGrams: 160 },
    { id: 'food-avocado', name: '牛油果（去核生）', category: '蔬果', kcalPer100g: 160, proteinPer100g: 2.0, carbsPer100g: 8.5, fatPer100g: 14.7, unitName: '半个', unitGrams: 75 },

    // 豆制品
    { id: 'food-tofu', name: '北豆腐/老豆腐（生）', category: '豆制品', kcalPer100g: 98, proteinPer100g: 12.2, carbsPer100g: 2.0, fatPer100g: 4.8, unitName: '块', unitGrams: 150 },
    { id: 'food-tofu-silk', name: '内酯豆腐（生）', category: '豆制品', kcalPer100g: 50, proteinPer100g: 5.0, carbsPer100g: 2.5, fatPer100g: 2.2, unitName: '盒', unitGrams: 300 },
    { id: 'food-soymilk', name: '无糖纯豆浆', category: '豆制品', kcalPer100g: 31, proteinPer100g: 3.0, carbsPer100g: 1.5, fatPer100g: 1.6, unitName: '杯', unitGrams: 300 },
    { id: 'food-edamame', name: '水煮毛豆仁（熟）', category: '豆制品', kcalPer100g: 122, proteinPer100g: 11.9, carbsPer100g: 9.9, fatPer100g: 5.2, unitName: '份', unitGrams: 100 },

    // 坚果油脂
    { id: 'food-almonds', name: '原味巴旦木/杏仁', category: '坚果油脂', kcalPer100g: 579, proteinPer100g: 21.2, carbsPer100g: 21.6, fatPer100g: 49.9, unitName: '小把', unitGrams: 20 },
    { id: 'food-walnuts', name: '原味核桃仁', category: '坚果油脂', kcalPer100g: 654, proteinPer100g: 15.2, carbsPer100g: 13.7, fatPer100g: 65.2, unitName: '小把', unitGrams: 20 },
    { id: 'food-peanut-butter', name: '纯花生酱（无糖）', category: '坚果油脂', kcalPer100g: 588, proteinPer100g: 25.0, carbsPer100g: 20.0, fatPer100g: 50.0, unitName: '勺', unitGrams: 15 },
    { id: 'food-olive-oil', name: '橄榄油/烹调用油', category: '坚果油脂', kcalPer100g: 884, proteinPer100g: 0.0, carbsPer100g: 0.0, fatPer100g: 100.0, unitName: '汤匙', unitGrams: 10 },

    // 补剂饮品
    { id: 'food-whey', name: '乳清蛋白粉（干）', category: '补剂饮品', kcalPer100g: 390, proteinPer100g: 78.0, carbsPer100g: 8.0, fatPer100g: 5.0, unitName: '勺', unitGrams: 30 },
    { id: 'food-iso-whey', name: '分离乳清蛋白粉（干）', category: '补剂饮品', kcalPer100g: 370, proteinPer100g: 86.0, carbsPer100g: 3.0, fatPer100g: 1.5, unitName: '勺', unitGrams: 30 },
    { id: 'food-protein-bar', name: '健身蛋白棒', category: '补剂饮品', kcalPer100g: 365, proteinPer100g: 32.0, carbsPer100g: 36.0, fatPer100g: 11.0, unitName: '根', unitGrams: 60 },
    { id: 'food-americano', name: '冰美式咖啡（无糖）', category: '补剂饮品', kcalPer100g: 2, proteinPer100g: 0.1, carbsPer100g: 0.0, fatPer100g: 0.0, unitName: '大杯', unitGrams: 400 },
    { id: 'food-latte', name: '拿铁咖啡（无糖全脂奶）', category: '补剂饮品', kcalPer100g: 42, proteinPer100g: 2.2, carbsPer100g: 3.3, fatPer100g: 2.3, unitName: '大杯', unitGrams: 400 },

    // 快餐外卖
    { id: 'food-poke-bowl', name: '轻食鸡胸谷物沙拉碗（含酱）', category: '快餐外卖', kcalPer100g: 128, proteinPer100g: 10.5, carbsPer100g: 13.5, fatPer100g: 3.8, unitName: '份', unitGrams: 400 },
    { id: 'food-subway-chicken', name: '全麦烤鸡胸三明治', category: '快餐外卖', kcalPer100g: 158, proteinPer100g: 11.2, carbsPer100g: 21.5, fatPer100g: 2.8, unitName: '6英寸', unitGrams: 230 },
    { id: 'food-beef-noodle', name: '兰州牛肉拉面（带汤）', category: '快餐外卖', kcalPer100g: 115, proteinPer100g: 5.2, carbsPer100g: 18.0, fatPer100g: 2.4, unitName: '碗', unitGrams: 550 },
    { id: 'food-dumpling', name: '猪肉白菜水饺（熟）', category: '快餐外卖', kcalPer100g: 218, proteinPer100g: 8.5, carbsPer100g: 27.5, fatPer100g: 8.2, unitName: '10个', unitGrams: 200 },
    { id: 'food-malatang-light', name: '清汤麻辣烫（荤素均衡）', category: '快餐外卖', kcalPer100g: 95, proteinPer100g: 6.8, carbsPer100g: 8.0, fatPer100g: 4.0, unitName: '碗', unitGrams: 500 }
  ];

  var MUSCLE_GROUPS = ['全部', '胸', '背', '腿', '肩', '手臂', '核心', '自定义'];

  var BUILTIN_STRENGTH = [
    // 胸
    { id: 'ex-bench', name: '杠铃平板卧推', muscleGroup: '胸', isUnilateral: false, isBodyweight: false },
    { id: 'ex-incline-barbell', name: '上斜杠铃卧推', muscleGroup: '胸', isUnilateral: false, isBodyweight: false },
    { id: 'ex-incline-db', name: '上斜哑铃卧推', muscleGroup: '胸', isUnilateral: true, isBodyweight: false },
    { id: 'ex-flat-db', name: '平板哑铃卧推', muscleGroup: '胸', isUnilateral: true, isBodyweight: false },
    { id: 'ex-cable-fly', name: '龙门架绳索夹胸', muscleGroup: '胸', isUnilateral: true, isBodyweight: false },
    { id: 'ex-pec-deck', name: '蝴蝶机夹胸', muscleGroup: '胸', isUnilateral: false, isBodyweight: false },
    { id: 'ex-dips', name: '双杠臂屈伸（胸/三头）', muscleGroup: '胸', isUnilateral: false, isBodyweight: true },
    { id: 'ex-pushup', name: '俯卧撑（徒手）', muscleGroup: '胸', isUnilateral: false, isBodyweight: true },

    // 背
    { id: 'ex-pullup', name: '引体向上（徒手）', muscleGroup: '背', isUnilateral: false, isBodyweight: true },
    { id: 'ex-lat-pulldown', name: '高位下拉', muscleGroup: '背', isUnilateral: false, isBodyweight: false },
    { id: 'ex-barbell-row', name: '俯身杠铃划船', muscleGroup: '背', isUnilateral: false, isBodyweight: false },
    { id: 'ex-seated-row', name: '坐姿绳索划船', muscleGroup: '背', isUnilateral: false, isBodyweight: false },
    { id: 'ex-db-row', name: '单臂哑铃划船', muscleGroup: '背', isUnilateral: true, isBodyweight: false },
    { id: 'ex-straight-arm', name: '直臂下压', muscleGroup: '背', isUnilateral: false, isBodyweight: false },
    { id: 'ex-deadlift', name: '传统硬拉', muscleGroup: '背', isUnilateral: false, isBodyweight: false },

    // 腿
    { id: 'ex-squat', name: '杠铃深蹲', muscleGroup: '腿', isUnilateral: false, isBodyweight: false },
    { id: 'ex-leg-press', name: '倒蹬/腿举', muscleGroup: '腿', isUnilateral: false, isBodyweight: false },
    { id: 'ex-rdl', name: '罗马尼亚硬拉（RDL）', muscleGroup: '腿', isUnilateral: false, isBodyweight: false },
    { id: 'ex-bulgarian', name: '保加利亚分腿蹲', muscleGroup: '腿', isUnilateral: true, isBodyweight: false },
    { id: 'ex-leg-ext', name: '坐姿腿屈伸', muscleGroup: '腿', isUnilateral: false, isBodyweight: false },
    { id: 'ex-leg-curl', name: '俯卧/坐姿腿弯举', muscleGroup: '腿', isUnilateral: false, isBodyweight: false },
    { id: 'ex-hip-thrust', name: '杠铃臀推', muscleGroup: '腿', isUnilateral: false, isBodyweight: false },
    { id: 'ex-calf-raise', name: '站姿提踵', muscleGroup: '腿', isUnilateral: false, isBodyweight: false },

    // 肩
    { id: 'ex-ohp-barbell', name: '杠铃站姿推举', muscleGroup: '肩', isUnilateral: false, isBodyweight: false },
    { id: 'ex-ohp', name: '哑铃坐姿推举', muscleGroup: '肩', isUnilateral: true, isBodyweight: false },
    { id: 'ex-lat-raise', name: '哑铃侧平举', muscleGroup: '肩', isUnilateral: true, isBodyweight: false },
    { id: 'ex-face-pull', name: '绳索面拉', muscleGroup: '肩', isUnilateral: false, isBodyweight: false },
    { id: 'ex-rear-delt', name: '反向蝴蝶机飞鸟', muscleGroup: '肩', isUnilateral: false, isBodyweight: false },

    // 手臂
    { id: 'ex-bicep-curl', name: '杠铃/曲杆二头弯举', muscleGroup: '手臂', isUnilateral: false, isBodyweight: false },
    { id: 'ex-hammer-curl', name: '哑铃锤式弯举', muscleGroup: '手臂', isUnilateral: true, isBodyweight: false },
    { id: 'ex-tricep-pushdown', name: '绳索三头下压', muscleGroup: '手臂', isUnilateral: false, isBodyweight: false },
    { id: 'ex-overhead-ext', name: '颈后哑铃/绳索臂屈伸', muscleGroup: '手臂', isUnilateral: false, isBodyweight: false },

    // 核心
    { id: 'ex-cable-crunch', name: '跪姿绳索卷腹', muscleGroup: '核心', isUnilateral: false, isBodyweight: false },
    { id: 'ex-hanging-leg', name: '悬垂举腿（徒手）', muscleGroup: '核心', isUnilateral: false, isBodyweight: true },
    { id: 'ex-ab-wheel', name: '健腹轮（徒手）', muscleGroup: '核心', isUnilateral: false, isBodyweight: true }
  ];

  var BUILTIN_CARDIO = [
    { id: 'cardio-run', name: '跑步 / 跑步机', inputMode: 'acsm', acsmMode: 'run', defaultSpeedKmh: 9.0, defaultInclinePct: 1.0 },
    { id: 'cardio-walk', name: '爬坡快走 / 健走', inputMode: 'acsm', acsmMode: 'walk', defaultSpeedKmh: 4.8, defaultInclinePct: 10.0 },
    { id: 'cardio-bike', name: '动感单车 / 骑行', inputMode: 'level', mets: { low: 4.5, medium: 6.8, high: 9.0 } },
    { id: 'cardio-jump', name: '跳绳', inputMode: 'level', mets: { low: 8.0, medium: 10.0, high: 12.0 } },
    { id: 'cardio-swim', name: '游泳', inputMode: 'level', mets: { low: 5.8, medium: 7.5, high: 9.8 } },
    { id: 'cardio-elliptical', name: '椭圆机', inputMode: 'level', mets: { low: 4.5, medium: 5.8, high: 7.5 } },
    { id: 'cardio-row', name: '划船机', inputMode: 'level', mets: { low: 4.8, medium: 7.0, high: 9.5 } },
    { id: 'cardio-hula', name: '呼啦圈', inputMode: 'level', mets: { low: 3.5, medium: 5.0, high: 6.5 } }
  ];

  var PRESET_COMBOS = [
    {
      id: 'combo-breakfast-oats',
      name: '经典高蛋白燕麦早餐',
      mealType: 'breakfast',
      items: [
        { foodId: 'food-oats-raw', grams: 50 },
        { foodId: 'food-milk-skim', grams: 250 },
        { foodId: 'food-egg-boiled', grams: 100 }
      ]
    },
    {
      id: 'combo-lunch-chicken',
      name: '减脂鸡胸标准午餐',
      mealType: 'lunch',
      items: [
        { foodId: 'food-rice-cooked', grams: 180 },
        { foodId: 'food-chicken-cooked', grams: 160 },
        { foodId: 'food-broccoli', grams: 180 }
      ]
    },
    {
      id: 'combo-dinner-beef',
      name: '增肌牛肉红薯晚餐',
      mealType: 'dinner',
      items: [
        { foodId: 'food-sweet-potato', grams: 220 },
        { foodId: 'food-beef-lean-cooked', grams: 160 },
        { foodId: 'food-lettuce', grams: 160 }
      ]
    },
    {
      id: 'combo-post-workout',
      name: '练后蛋白粉 + 香蕉',
      mealType: 'snack',
      items: [
        { foodId: 'food-whey', grams: 30 },
        { foodId: 'food-banana', grams: 110 }
      ]
    }
  ];

  root.FitCatalog = {
    FOOD_CATEGORIES: FOOD_CATEGORIES,
    BUILTIN_FOODS: BUILTIN_FOODS,
    MUSCLE_GROUPS: MUSCLE_GROUPS,
    BUILTIN_STRENGTH: BUILTIN_STRENGTH,
    BUILTIN_CARDIO: BUILTIN_CARDIO,
    PRESET_COMBOS: PRESET_COMBOS
  };
})(typeof self !== 'undefined' ? self : this);
