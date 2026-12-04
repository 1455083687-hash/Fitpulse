/**
 * Comprehensive built-in Chinese daily meal & fitness food catalog (360+ items),
 * strength & cardio libraries, and preset meal combos.
 *
 * Nutrition data references (all values per 100g edible portion):
 * - 《中国食物成分表》标准版（第6版） (China Food Composition Tables, 6th Ed.)
 * - USDA FoodData Central (SR Legacy / Foundation Foods)
 * - Keep / 薄荷健康 mainstream Chinese home-dish & takeout averages
 * - Official published nutrition tables for chain brands (McDonald's CN, KFC CN, Subway, Luckin, Chagee, Heytea)
 *
 * Important conventions:
 * - Bone-in meats (chicken thigh/drumstick/wings, ribs, fish, skewers) and peeled produce are always
 *   normalized to edible portion (可食部), and unitGrams reflects realistic single-serving edible weight.
 * - All entries are strictly deduplicated by ID and name, and validated against Atwater energy consistency.
 */
(function (root) {
  'use strict';

  var FOOD_CATEGORIES = ['全部', '主食', '家常菜', '肉蛋奶', '蔬果', '豆制品', '快餐外卖', '零食甜点', '坚果油脂', '补剂饮品', '自定义'];

  var BUILTIN_FOODS = [
    // ==================== 1. 主食（48 项） ====================
    { id: 'food-rice-cooked', name: '白米饭（熟）', category: '主食', kcalPer100g: 116, proteinPer100g: 2.6, carbsPer100g: 25.9, fatPer100g: 0.3, unitName: '小碗', unitGrams: 150 },
    { id: 'food-brown-rice-cooked', name: '糙米/杂粮饭（熟）', category: '主食', kcalPer100g: 112, proteinPer100g: 2.8, carbsPer100g: 23.5, fatPer100g: 0.9, unitName: '小碗', unitGrams: 150 },
    { id: 'food-black-rice-cooked', name: '黑米饭（熟）', category: '主食', kcalPer100g: 122, proteinPer100g: 3.2, carbsPer100g: 25.4, fatPer100g: 0.8, unitName: '小碗', unitGrams: 150 },
    { id: 'food-sticky-rice-cooked', name: '糯米饭（熟）', category: '主食', kcalPer100g: 116, proteinPer100g: 2.4, carbsPer100g: 26.0, fatPer100g: 0.3, unitName: '小碗', unitGrams: 150 },
    { id: 'food-rice-porridge', name: '白米粥/大米粥（熟）', category: '主食', kcalPer100g: 46, proteinPer100g: 1.1, carbsPer100g: 9.9, fatPer100g: 0.3, unitName: '碗', unitGrams: 250 },
    { id: 'food-millet-porridge', name: '小米粥（熟）', category: '主食', kcalPer100g: 46, proteinPer100g: 1.4, carbsPer100g: 8.4, fatPer100g: 0.7, unitName: '碗', unitGrams: 250 },
    { id: 'food-eight-treasure-porridge', name: '八宝粥/杂粮粥（无糖熟）', category: '主食', kcalPer100g: 75, proteinPer100g: 2.3, carbsPer100g: 15.2, fatPer100g: 0.5, unitName: '碗', unitGrams: 250 },
    { id: 'food-oats-raw', name: '即食燕麦片（干）', category: '主食', kcalPer100g: 377, proteinPer100g: 13.5, carbsPer100g: 66.2, fatPer100g: 6.7, unitName: '勺', unitGrams: 40 },
    { id: 'food-sweet-potato', name: '蒸红薯/地瓜（熟）', category: '主食', kcalPer100g: 90, proteinPer100g: 1.6, carbsPer100g: 20.7, fatPer100g: 0.2, unitName: '中等个', unitGrams: 150 },
    { id: 'food-purple-potato', name: '蒸紫薯（熟）', category: '主食', kcalPer100g: 82, proteinPer100g: 1.5, carbsPer100g: 18.8, fatPer100g: 0.2, unitName: '个', unitGrams: 150 },
    { id: 'food-potato-steamed', name: '蒸土豆（熟）', category: '主食', kcalPer100g: 81, proteinPer100g: 2.0, carbsPer100g: 17.8, fatPer100g: 0.1, unitName: '个', unitGrams: 150 },
    { id: 'food-corn', name: '水煮甜玉米（熟，可食粒）', category: '主食', kcalPer100g: 106, proteinPer100g: 3.3, carbsPer100g: 21.0, fatPer100g: 1.2, unitName: '根（可食粒）', unitGrams: 120 },
    { id: 'food-yam-steamed', name: '蒸铁棍山药（熟）', category: '主食', kcalPer100g: 65, proteinPer100g: 1.9, carbsPer100g: 14.0, fatPer100g: 0.2, unitName: '段', unitGrams: 120 },
    { id: 'food-pumpkin-steamed', name: '蒸贝贝南瓜（熟）', category: '主食', kcalPer100g: 52, proteinPer100g: 1.3, carbsPer100g: 11.5, fatPer100g: 0.2, unitName: '块', unitGrams: 150 },
    { id: 'food-taro-steamed', name: '蒸芋头/荔浦芋头（熟）', category: '主食', kcalPer100g: 85, proteinPer100g: 2.2, carbsPer100g: 18.8, fatPer100g: 0.2, unitName: '块', unitGrams: 120 },
    { id: 'food-chestnut-steamed', name: '熟板栗仁（去壳）', category: '主食', kcalPer100g: 214, proteinPer100g: 4.2, carbsPer100g: 46.0, fatPer100g: 1.5, unitName: '份（约10颗）', unitGrams: 80 },
    { id: 'food-wholewheat-bread', name: '全麦吐司（熟）', category: '主食', kcalPer100g: 246, proteinPer100g: 9.5, carbsPer100g: 44.0, fatPer100g: 3.4, unitName: '片', unitGrams: 40 },
    { id: 'food-white-bread', name: '白吐司/切片面包（熟）', category: '主食', kcalPer100g: 266, proteinPer100g: 8.3, carbsPer100g: 49.4, fatPer100g: 3.6, unitName: '片', unitGrams: 40 },
    { id: 'food-bagel', name: '原味贝果（熟）', category: '主食', kcalPer100g: 257, proteinPer100g: 10.0, carbsPer100g: 50.5, fatPer100g: 1.6, unitName: '个', unitGrams: 95 },
    { id: 'food-baguette', name: '法棍/无糖欧包（熟）', category: '主食', kcalPer100g: 272, proteinPer100g: 10.5, carbsPer100g: 52.0, fatPer100g: 2.2, unitName: '块', unitGrams: 80 },
    { id: 'food-croissant', name: '法式可颂/牛角包', category: '主食', kcalPer100g: 406, proteinPer100g: 8.2, carbsPer100g: 45.8, fatPer100g: 21.0, unitName: '个', unitGrams: 60 },
    { id: 'food-pretzel-bread', name: '德式碱水面包/碱水结', category: '主食', kcalPer100g: 288, proteinPer100g: 9.2, carbsPer100g: 54.0, fatPer100g: 3.8, unitName: '个', unitGrams: 85 },
    { id: 'food-mantou', name: '白面馒头（熟）', category: '主食', kcalPer100g: 223, proteinPer100g: 7.0, carbsPer100g: 47.0, fatPer100g: 1.1, unitName: '个', unitGrams: 100 },
    { id: 'food-corn-wotou', name: '玉米面窝头（熟）', category: '主食', kcalPer100g: 198, proteinPer100g: 5.5, carbsPer100g: 41.0, fatPer100g: 1.5, unitName: '个', unitGrams: 80 },
    { id: 'food-huajuan', name: '葱油花卷（熟）', category: '主食', kcalPer100g: 217, proteinPer100g: 6.4, carbsPer100g: 45.2, fatPer100g: 1.3, unitName: '个', unitGrams: 90 },
    { id: 'food-soba-cooked', name: '荞麦面（熟）', category: '主食', kcalPer100g: 110, proteinPer100g: 5.0, carbsPer100g: 21.5, fatPer100g: 0.4, unitName: '碗', unitGrams: 200 },
    { id: 'food-noodles-cooked', name: '挂面/阳春面（熟）', category: '主食', kcalPer100g: 112, proteinPer100g: 3.6, carbsPer100g: 23.8, fatPer100g: 0.4, unitName: '碗', unitGrams: 220 },
    { id: 'food-pasta-raw', name: '意大利面（干）', category: '主食', kcalPer100g: 356, proteinPer100g: 12.5, carbsPer100g: 72.0, fatPer100g: 1.5, unitName: '份', unitGrams: 80 },
    { id: 'food-udon-cooked', name: '乌冬面（熟）', category: '主食', kcalPer100g: 105, proteinPer100g: 2.6, carbsPer100g: 21.6, fatPer100g: 0.4, unitName: '碗', unitGrams: 200 },
    { id: 'food-rice-noodle-cooked', name: '米粉/河粉（熟）', category: '主食', kcalPer100g: 109, proteinPer100g: 1.8, carbsPer100g: 24.9, fatPer100g: 0.2, unitName: '碗', unitGrams: 220 },
    { id: 'food-vermicelli-cooked', name: '红薯粉/粉丝（泡发熟）', category: '主食', kcalPer100g: 102, proteinPer100g: 0.3, carbsPer100g: 25.0, fatPer100g: 0.1, unitName: '份', unitGrams: 150 },
    { id: 'food-quinoa-cooked', name: '三色藜麦（熟）', category: '主食', kcalPer100g: 120, proteinPer100g: 4.4, carbsPer100g: 21.3, fatPer100g: 1.9, unitName: '碗', unitGrams: 150 },
    { id: 'food-rice-cake', name: '年糕/水磨年糕（熟）', category: '主食', kcalPer100g: 154, proteinPer100g: 3.3, carbsPer100g: 34.7, fatPer100g: 0.6, unitName: '份', unitGrams: 150 },
    { id: 'food-egg-fried-rice', name: '蛋炒饭（熟）', category: '主食', kcalPer100g: 175, proteinPer100g: 5.0, carbsPer100g: 25.5, fatPer100g: 6.0, unitName: '碗', unitGrams: 250 },
    { id: 'food-fried-noodles', name: '炒面/干炒牛河（熟）', category: '主食', kcalPer100g: 185, proteinPer100g: 5.8, carbsPer100g: 25.0, fatPer100g: 6.8, unitName: '份', unitGrams: 300 },
    { id: 'food-zhajiangmian', name: '老北京炸酱面（熟拌匀）', category: '主食', kcalPer100g: 162, proteinPer100g: 6.5, carbsPer100g: 23.0, fatPer100g: 4.8, unitName: '碗', unitGrams: 320 },
    { id: 'food-reganmian', name: '武汉热干面（含芝麻酱）', category: '主食', kcalPer100g: 205, proteinPer100g: 6.8, carbsPer100g: 28.5, fatPer100g: 7.2, unitName: '碗', unitGrams: 280 },
    { id: 'food-dandanmian', name: '川味担担面（带红油肉末）', category: '主食', kcalPer100g: 192, proteinPer100g: 6.2, carbsPer100g: 24.5, fatPer100g: 7.6, unitName: '碗', unitGrams: 260 },
    { id: 'food-chongqing-noodle', name: '重庆小面（带红油半汤）', category: '主食', kcalPer100g: 138, proteinPer100g: 4.2, carbsPer100g: 19.5, fatPer100g: 4.8, unitName: '碗', unitGrams: 350 },
    { id: 'food-scallion-noodle', name: '上海葱油拌面', category: '主食', kcalPer100g: 178, proteinPer100g: 4.8, carbsPer100g: 26.5, fatPer100g: 5.8, unitName: '碗', unitGrams: 260 },
    { id: 'food-shouzhuabing', name: '原味手抓饼（不含加料）', category: '主食', kcalPer100g: 328, proteinPer100g: 6.8, carbsPer100g: 44.0, fatPer100g: 13.8, unitName: '张', unitGrams: 100 },
    { id: 'food-congyoubing', name: '葱油饼（煎熟）', category: '主食', kcalPer100g: 295, proteinPer100g: 6.5, carbsPer100g: 41.5, fatPer100g: 11.5, unitName: '张', unitGrams: 110 },
    { id: 'food-jidan-guanbing', name: '鸡蛋灌饼（加蛋生菜）', category: '主食', kcalPer100g: 238, proteinPer100g: 8.2, carbsPer100g: 28.0, fatPer100g: 10.2, unitName: '套', unitGrams: 190 },
    { id: 'food-jiucai-hezi', name: '韭菜鸡蛋盒子（煎熟）', category: '主食', kcalPer100g: 225, proteinPer100g: 6.5, carbsPer100g: 26.5, fatPer100g: 10.2, unitName: '个', unitGrams: 130 },
    { id: 'food-roujiamo', name: '西安腊汁肉夹馍（肥瘦）', category: '主食', kcalPer100g: 265, proteinPer100g: 11.2, carbsPer100g: 28.5, fatPer100g: 11.8, unitName: '个', unitGrams: 180 },
    { id: 'food-shengjianbao', name: '生煎包/锅贴（猪肉熟）', category: '主食', kcalPer100g: 262, proteinPer100g: 8.5, carbsPer100g: 30.0, fatPer100g: 12.0, unitName: '4个', unitGrams: 160 },
    { id: 'food-kaolengmian', name: '东北烤冷面（加蛋加肠）', category: '主食', kcalPer100g: 218, proteinPer100g: 7.5, carbsPer100g: 27.0, fatPer100g: 8.8, unitName: '份', unitGrams: 260 },
    { id: 'food-naan-bread', name: '新疆馕/芝麻烤馕', category: '主食', kcalPer100g: 308, proteinPer100g: 9.0, carbsPer100g: 57.0, fatPer100g: 4.8, unitName: '半个', unitGrams: 120 },

    // ==================== 2. 家常菜（92 项，南北常见菜品） ====================
    // 禽蛋类家常菜
    { id: 'food-dish-tomato-egg', name: '番茄炒蛋（西红柿炒鸡蛋）', category: '家常菜', kcalPer100g: 102, proteinPer100g: 4.8, carbsPer100g: 5.2, fatPer100g: 6.8, unitName: '份', unitGrams: 200 },
    { id: 'food-dish-chive-egg', name: '韭菜炒鸡蛋', category: '家常菜', kcalPer100g: 115, proteinPer100g: 6.5, carbsPer100g: 3.0, fatPer100g: 8.5, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-bittergourd-egg', name: '苦瓜炒鸡蛋', category: '家常菜', kcalPer100g: 96, proteinPer100g: 5.8, carbsPer100g: 3.2, fatPer100g: 6.6, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-pepper-egg', name: '青椒炒鸡蛋', category: '家常菜', kcalPer100g: 108, proteinPer100g: 6.0, carbsPer100g: 3.5, fatPer100g: 7.8, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-luffa-egg', name: '丝瓜炒鸡蛋', category: '家常菜', kcalPer100g: 86, proteinPer100g: 4.8, carbsPer100g: 3.8, fatPer100g: 5.8, unitName: '份', unitGrams: 200 },
    { id: 'food-dish-shrimp-egg', name: '虾仁滑蛋', category: '家常菜', kcalPer100g: 122, proteinPer100g: 12.5, carbsPer100g: 1.5, fatPer100g: 7.2, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-onion-egg', name: '洋葱炒鸡蛋', category: '家常菜', kcalPer100g: 110, proteinPer100g: 5.5, carbsPer100g: 5.8, fatPer100g: 7.2, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-pork-steamed-egg', name: '肉末蒸蛋', category: '家常菜', kcalPer100g: 95, proteinPer100g: 7.8, carbsPer100g: 1.5, fatPer100g: 6.4, unitName: '碗', unitGrams: 180 },
    { id: 'food-dish-kungpao-chicken', name: '宫保鸡丁', category: '家常菜', kcalPer100g: 196, proteinPer100g: 16.5, carbsPer100g: 7.5, fatPer100g: 11.2, unitName: '份', unitGrams: 200 },
    { id: 'food-dish-cola-wings', name: '可乐鸡翅（去骨可食部）', category: '家常菜', kcalPer100g: 218, proteinPer100g: 17.2, carbsPer100g: 11.5, fatPer100g: 11.4, unitName: '3只（可食部）', unitGrams: 105 },
    { id: 'food-dish-white-cut-chicken-skinless', name: '白切鸡（去皮去骨）', category: '家常菜', kcalPer100g: 162, proteinPer100g: 23.5, carbsPer100g: 0.5, fatPer100g: 7.2, unitName: '份', unitGrams: 120 },
    { id: 'food-dish-white-cut-chicken', name: '白切鸡（带皮去骨）', category: '家常菜', kcalPer100g: 212, proteinPer100g: 20.5, carbsPer100g: 0.5, fatPer100g: 14.2, unitName: '份', unitGrams: 120 },
    { id: 'food-dish-saliva-chicken', name: '口水鸡（去骨，含红油）', category: '家常菜', kcalPer100g: 224, proteinPer100g: 18.5, carbsPer100g: 3.2, fatPer100g: 15.2, unitName: '份', unitGrams: 150 },
    { id: 'food-dish-huangmenji', name: '黄焖鸡（去骨带配菜）', category: '家常菜', kcalPer100g: 152, proteinPer100g: 13.5, carbsPer100g: 6.0, fatPer100g: 8.2, unitName: '份', unitGrams: 250 },
    { id: 'food-dish-dapanji', name: '新疆大盘鸡（去骨带土豆）', category: '家常菜', kcalPer100g: 148, proteinPer100g: 11.8, carbsPer100g: 8.5, fatPer100g: 7.4, unitName: '份', unitGrams: 250 },
    { id: 'food-dish-laziji', name: '重庆辣子鸡丁', category: '家常菜', kcalPer100g: 268, proteinPer100g: 19.5, carbsPer100g: 5.5, fatPer100g: 18.8, unitName: '份', unitGrams: 150 },
    { id: 'food-dish-mushroom-chicken', name: '香菇滑鸡/小鸡炖蘑菇（去骨）', category: '家常菜', kcalPer100g: 138, proteinPer100g: 14.8, carbsPer100g: 4.0, fatPer100g: 6.8, unitName: '份', unitGrams: 200 },
    { id: 'food-dish-teriyaki-chicken', name: '照烧鸡腿排（带皮熟）', category: '家常菜', kcalPer100g: 215, proteinPer100g: 18.5, carbsPer100g: 9.5, fatPer100g: 11.4, unitName: '块', unitGrams: 150 },
    { id: 'food-dish-salt-baked-chicken', name: '客家盐焗鸡（去骨可食部）', category: '家常菜', kcalPer100g: 205, proteinPer100g: 22.0, carbsPer100g: 0.8, fatPer100g: 12.6, unitName: '份', unitGrams: 120 },
    { id: 'food-dish-beer-duck', name: '啤酒鸭（去骨可食部）', category: '家常菜', kcalPer100g: 228, proteinPer100g: 16.5, carbsPer100g: 4.5, fatPer100g: 16.0, unitName: '份', unitGrams: 150 },

    // 猪牛羊类家常菜
    { id: 'food-dish-pepper-pork', name: '青椒炒肉丝', category: '家常菜', kcalPer100g: 142, proteinPer100g: 11.2, carbsPer100g: 3.8, fatPer100g: 9.2, unitName: '份', unitGrams: 200 },
    { id: 'food-dish-chili-pork', name: '农家小炒肉（辣椒炒五花肉）', category: '家常菜', kcalPer100g: 235, proteinPer100g: 12.0, carbsPer100g: 3.8, fatPer100g: 19.0, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-yuxiang-pork', name: '鱼香肉丝', category: '家常菜', kcalPer100g: 172, proteinPer100g: 11.5, carbsPer100g: 9.5, fatPer100g: 9.8, unitName: '份', unitGrams: 200 },
    { id: 'food-dish-jingjiang-pork', name: '京酱肉丝（不含豆皮）', category: '家常菜', kcalPer100g: 198, proteinPer100g: 16.0, carbsPer100g: 9.5, fatPer100g: 10.6, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-braised-pork', name: '红烧肉（五花肉）', category: '家常菜', kcalPer100g: 328, proteinPer100g: 11.8, carbsPer100g: 5.0, fatPer100g: 29.0, unitName: '份', unitGrams: 150 },
    { id: 'food-dish-huiguo-pork', name: '回锅肉', category: '家常菜', kcalPer100g: 305, proteinPer100g: 13.0, carbsPer100g: 4.0, fatPer100g: 26.2, unitName: '份', unitGrams: 150 },
    { id: 'food-dish-meicai-pork', name: '梅菜扣肉', category: '家常菜', kcalPer100g: 295, proteinPer100g: 10.8, carbsPer100g: 6.5, fatPer100g: 25.0, unitName: '份', unitGrams: 150 },
    { id: 'food-dish-steamed-rice-pork', name: '粉蒸肉', category: '家常菜', kcalPer100g: 278, proteinPer100g: 10.5, carbsPer100g: 14.5, fatPer100g: 19.8, unitName: '份', unitGrams: 150 },
    { id: 'food-dish-lion-head', name: '红烧狮子头/四喜丸子', category: '家常菜', kcalPer100g: 242, proteinPer100g: 13.2, carbsPer100g: 8.5, fatPer100g: 17.2, unitName: '个', unitGrams: 100 },
    { id: 'food-dish-guobaorou', name: '东北锅包肉', category: '家常菜', kcalPer100g: 285, proteinPer100g: 13.5, carbsPer100g: 22.0, fatPer100g: 15.8, unitName: '份', unitGrams: 160 },
    { id: 'food-dish-braised-ribs', name: '红烧排骨（可食部）', category: '家常菜', kcalPer100g: 305, proteinPer100g: 16.5, carbsPer100g: 6.0, fatPer100g: 24.0, unitName: '份（可食部）', unitGrams: 120 },
    { id: 'food-dish-sweet-sour-ribs', name: '糖醋排骨（可食部）', category: '家常菜', kcalPer100g: 282, proteinPer100g: 15.5, carbsPer100g: 16.5, fatPer100g: 17.2, unitName: '份（可食部）', unitGrams: 120 },
    { id: 'food-dish-sweet-sour-pork', name: '糖醋里脊', category: '家常菜', kcalPer100g: 258, proteinPer100g: 14.0, carbsPer100g: 20.5, fatPer100g: 13.4, unitName: '份', unitGrams: 160 },
    { id: 'food-dish-braised-trotter', name: '红烧猪蹄（去骨可食部）', category: '家常菜', kcalPer100g: 275, proteinPer100g: 18.0, carbsPer100g: 4.0, fatPer100g: 20.8, unitName: '份（可食部）', unitGrams: 120 },
    { id: 'food-dish-garlic-pork-belly', name: '蒜泥白肉', category: '家常菜', kcalPer100g: 298, proteinPer100g: 12.2, carbsPer100g: 2.5, fatPer100g: 26.5, unitName: '份', unitGrams: 120 },
    { id: 'food-dish-garlic-sprout-pork', name: '蒜苔炒肉', category: '家常菜', kcalPer100g: 148, proteinPer100g: 9.8, carbsPer100g: 6.5, fatPer100g: 9.2, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-celery-pork', name: '芹菜炒肉丝', category: '家常菜', kcalPer100g: 128, proteinPer100g: 10.5, carbsPer100g: 3.5, fatPer100g: 8.0, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-woodear-pork', name: '木耳炒肉片', category: '家常菜', kcalPer100g: 136, proteinPer100g: 10.2, carbsPer100g: 4.5, fatPer100g: 8.6, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-muxu-pork', name: '木须肉（木耳黄瓜鸡蛋瘦肉）', category: '家常菜', kcalPer100g: 132, proteinPer100g: 9.5, carbsPer100g: 4.0, fatPer100g: 8.6, unitName: '份', unitGrams: 200 },
    { id: 'food-dish-snowpea-bacon', name: '荷兰豆炒腊肉', category: '家常菜', kcalPer100g: 192, proteinPer100g: 8.5, carbsPer100g: 6.5, fatPer100g: 14.8, unitName: '份', unitGrams: 160 },
    { id: 'food-dish-boiled-pork', name: '水煮肉片（沥汤）', category: '家常菜', kcalPer100g: 162, proteinPer100g: 13.5, carbsPer100g: 4.5, fatPer100g: 10.0, unitName: '份', unitGrams: 200 },
    { id: 'food-dish-stirfry-beef', name: '小炒黄牛肉', category: '家常菜', kcalPer100g: 178, proteinPer100g: 16.0, carbsPer100g: 3.5, fatPer100g: 11.0, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-boiled-beef', name: '水煮牛肉（沥汤）', category: '家常菜', kcalPer100g: 135, proteinPer100g: 15.2, carbsPer100g: 3.8, fatPer100g: 6.5, unitName: '份', unitGrams: 200 },
    { id: 'food-dish-onion-beef', name: '洋葱炒牛肉', category: '家常菜', kcalPer100g: 145, proteinPer100g: 13.8, carbsPer100g: 6.0, fatPer100g: 7.2, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-blackpepper-beef', name: '黑椒牛柳', category: '家常菜', kcalPer100g: 172, proteinPer100g: 16.8, carbsPer100g: 5.5, fatPer100g: 9.2, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-sour-beef', name: '酸汤肥牛（沥汤）', category: '家常菜', kcalPer100g: 188, proteinPer100g: 11.5, carbsPer100g: 3.5, fatPer100g: 14.2, unitName: '份', unitGrams: 200 },
    { id: 'food-dish-tomato-brisket', name: '西红柿炖牛腩', category: '家常菜', kcalPer100g: 158, proteinPer100g: 13.8, carbsPer100g: 5.0, fatPer100g: 9.2, unitName: '份', unitGrams: 220 },
    { id: 'food-dish-potato-brisket', name: '土豆炖牛腩', category: '家常菜', kcalPer100g: 165, proteinPer100g: 12.2, carbsPer100g: 9.5, fatPer100g: 8.8, unitName: '份', unitGrams: 220 },
    { id: 'food-dish-scallion-lamb', name: '葱爆羊肉', category: '家常菜', kcalPer100g: 196, proteinPer100g: 15.5, carbsPer100g: 4.5, fatPer100g: 13.0, unitName: '份', unitGrams: 160 },
    { id: 'food-dish-cumin-lamb', name: '孜然羊肉', category: '家常菜', kcalPer100g: 224, proteinPer100g: 17.0, carbsPer100g: 4.0, fatPer100g: 15.5, unitName: '份', unitGrams: 150 },
    { id: 'food-dish-radish-lamb', name: '萝卜炖羊肉（连汤带肉）', category: '家常菜', kcalPer100g: 108, proteinPer100g: 8.5, carbsPer100g: 4.2, fatPer100g: 6.4, unitName: '碗', unitGrams: 250 },
    { id: 'food-dish-maoxuewang', name: '毛血旺（沥汤）', category: '家常菜', kcalPer100g: 168, proteinPer100g: 10.5, carbsPer100g: 3.5, fatPer100g: 12.5, unitName: '份', unitGrams: 200 },

    // 水产海鲜家常菜
    { id: 'food-dish-steamed-bass', name: '清蒸鲈鱼（去骨可食部）', category: '家常菜', kcalPer100g: 105, proteinPer100g: 18.8, carbsPer100g: 1.2, fatPer100g: 2.8, unitName: '份（可食部）', unitGrams: 150 },
    { id: 'food-dish-steamed-turbot', name: '清蒸多宝鱼/桂鱼（去骨可食部）', category: '家常菜', kcalPer100g: 108, proteinPer100g: 18.5, carbsPer100g: 1.0, fatPer100g: 3.2, unitName: '份（可食部）', unitGrams: 150 },
    { id: 'food-dish-braised-carp', name: '红烧草鱼/鲫鱼（去骨可食部）', category: '家常菜', kcalPer100g: 152, proteinPer100g: 16.5, carbsPer100g: 3.5, fatPer100g: 8.0, unitName: '份（可食部）', unitGrams: 150 },
    { id: 'food-dish-sweet-sour-fish', name: '松鼠桂鱼/糖醋鱼（去骨可食部）', category: '家常菜', kcalPer100g: 235, proteinPer100g: 14.5, carbsPer100g: 18.5, fatPer100g: 11.4, unitName: '份（可食部）', unitGrams: 150 },
    { id: 'food-dish-braised-hairtail', name: '红烧带鱼（去骨可食部）', category: '家常菜', kcalPer100g: 175, proteinPer100g: 17.5, carbsPer100g: 3.5, fatPer100g: 10.2, unitName: '份（可食部）', unitGrams: 120 },
    { id: 'food-dish-sauerkraut-fish', name: '酸菜鱼（鱼片，沥汤）', category: '家常菜', kcalPer100g: 102, proteinPer100g: 14.5, carbsPer100g: 2.8, fatPer100g: 3.6, unitName: '份', unitGrams: 200 },
    { id: 'food-dish-stirfry-shrimp', name: '清炒虾仁', category: '家常菜', kcalPer100g: 118, proteinPer100g: 17.5, carbsPer100g: 2.0, fatPer100g: 4.5, unitName: '份', unitGrams: 150 },
    { id: 'food-dish-braised-shrimp', name: '油焖大虾（去壳可食部）', category: '家常菜', kcalPer100g: 156, proteinPer100g: 18.2, carbsPer100g: 5.5, fatPer100g: 6.8, unitName: '份（可食部）', unitGrams: 120 },
    { id: 'food-dish-garlic-scallop', name: '蒜蓉粉丝蒸扇贝（去壳可食部）', category: '家常菜', kcalPer100g: 112, proteinPer100g: 11.5, carbsPer100g: 8.5, fatPer100g: 3.5, unitName: '4只（可食部）', unitGrams: 120 },
    { id: 'food-dish-spicy-clam', name: '辣炒花蛤/蚬子（去壳可食部）', category: '家常菜', kcalPer100g: 98, proteinPer100g: 11.2, carbsPer100g: 3.5, fatPer100g: 4.2, unitName: '份（可食部）', unitGrams: 120 },
    { id: 'food-dish-stirfry-squid', name: '爆炒鱿鱼/铁板鱿鱼', category: '家常菜', kcalPer100g: 142, proteinPer100g: 16.5, carbsPer100g: 3.5, fatPer100g: 6.8, unitName: '份', unitGrams: 150 },
    { id: 'food-dish-crayfish', name: '麻辣/蒜蓉小龙虾（去壳虾尾）', category: '家常菜', kcalPer100g: 138, proteinPer100g: 17.5, carbsPer100g: 2.5, fatPer100g: 6.5, unitName: '份（虾尾净重）', unitGrams: 150 },

    // 豆类、素菜、凉菜与汤羹
    { id: 'food-dish-mapo-tofu', name: '麻婆豆腐', category: '家常菜', kcalPer100g: 118, proteinPer100g: 8.5, carbsPer100g: 3.8, fatPer100g: 7.6, unitName: '份', unitGrams: 220 },
    { id: 'food-dish-braised-tofu', name: '家常红烧豆腐', category: '家常菜', kcalPer100g: 124, proteinPer100g: 9.2, carbsPer100g: 4.5, fatPer100g: 7.8, unitName: '份', unitGrams: 200 },
    { id: 'food-dish-pidan-tofu', name: '皮蛋拌豆腐', category: '家常菜', kcalPer100g: 88, proteinPer100g: 7.5, carbsPer100g: 3.0, fatPer100g: 5.0, unitName: '份', unitGrams: 200 },
    { id: 'food-dish-celery-tofu', name: '芹菜炒香干/豆干', category: '家常菜', kcalPer100g: 105, proteinPer100g: 7.2, carbsPer100g: 4.5, fatPer100g: 6.5, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-minced-pork-eggplant', name: '肉末茄子/红烧茄子', category: '家常菜', kcalPer100g: 160, proteinPer100g: 4.5, carbsPer100g: 8.0, fatPer100g: 12.2, unitName: '份', unitGrams: 200 },
    { id: 'food-dish-disanxian', name: '地三鲜（过油茄子土豆青椒）', category: '家常菜', kcalPer100g: 162, proteinPer100g: 2.2, carbsPer100g: 12.5, fatPer100g: 11.5, unitName: '份', unitGrams: 200 },
    { id: 'food-dish-sour-potato', name: '酸辣土豆丝', category: '家常菜', kcalPer100g: 118, proteinPer100g: 2.0, carbsPer100g: 16.0, fatPer100g: 5.2, unitName: '份', unitGrams: 200 },
    { id: 'food-dish-dry-fried-beans', name: '干煸四季豆', category: '家常菜', kcalPer100g: 158, proteinPer100g: 3.8, carbsPer100g: 8.0, fatPer100g: 12.2, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-hand-torn-cabbage', name: '手撕包菜/呛炒圆白菜', category: '家常菜', kcalPer100g: 76, proteinPer100g: 1.8, carbsPer100g: 5.2, fatPer100g: 5.4, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-vinegar-cabbage', name: '醋溜大白菜', category: '家常菜', kcalPer100g: 62, proteinPer100g: 1.5, carbsPer100g: 4.5, fatPer100g: 4.2, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-drypot-cauliflower', name: '干锅花菜（含五花肉片）', category: '家常菜', kcalPer100g: 132, proteinPer100g: 4.2, carbsPer100g: 6.0, fatPer100g: 10.2, unitName: '份', unitGrams: 200 },
    { id: 'food-dish-tomato-cauliflower', name: '番茄炒菜花', category: '家常菜', kcalPer100g: 68, proteinPer100g: 2.2, carbsPer100g: 5.8, fatPer100g: 4.0, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-oyster-lettuce', name: '蚝油生菜', category: '家常菜', kcalPer100g: 46, proteinPer100g: 1.5, carbsPer100g: 3.8, fatPer100g: 2.8, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-garlic-broccoli', name: '蒜蓉西兰花', category: '家常菜', kcalPer100g: 62, proteinPer100g: 3.2, carbsPer100g: 5.5, fatPer100g: 3.2, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-stirfry-greens', name: '清炒时蔬（油麦菜/空心菜/菜心）', category: '家常菜', kcalPer100g: 52, proteinPer100g: 1.8, carbsPer100g: 3.5, fatPer100g: 3.4, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-mushroom-bokchoy', name: '香菇青菜', category: '家常菜', kcalPer100g: 56, proteinPer100g: 2.4, carbsPer100g: 4.5, fatPer100g: 3.2, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-stirfry-zucchini', name: '清炒西葫芦', category: '家常菜', kcalPer100g: 54, proteinPer100g: 1.2, carbsPer100g: 4.2, fatPer100g: 3.6, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-stirfry-beansprout', name: '清炒绿豆芽', category: '家常菜', kcalPer100g: 58, proteinPer100g: 2.4, carbsPer100g: 4.0, fatPer100g: 3.6, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-cabbage-tofu-vermicelli', name: '白菜豆腐炖粉条', category: '家常菜', kcalPer100g: 72, proteinPer100g: 3.8, carbsPer100g: 7.5, fatPer100g: 3.0, unitName: '份', unitGrams: 250 },
    { id: 'food-dish-cucumber-salad', name: '拍黄瓜/凉拌黄瓜', category: '家常菜', kcalPer100g: 36, proteinPer100g: 0.9, carbsPer100g: 3.8, fatPer100g: 2.0, unitName: '份', unitGrams: 180 },
    { id: 'food-dish-woodear-salad', name: '凉拌黑木耳', category: '家常菜', kcalPer100g: 48, proteinPer100g: 1.6, carbsPer100g: 6.5, fatPer100g: 1.8, unitName: '份', unitGrams: 150 },
    { id: 'food-dish-kelp-salad', name: '凉拌海带丝', category: '家常菜', kcalPer100g: 42, proteinPer100g: 1.2, carbsPer100g: 4.5, fatPer100g: 2.2, unitName: '份', unitGrams: 150 },
    { id: 'food-dish-yuba-salad', name: '凉拌腐竹', category: '家常菜', kcalPer100g: 152, proteinPer100g: 12.0, carbsPer100g: 6.0, fatPer100g: 8.8, unitName: '份', unitGrams: 150 },
    { id: 'food-dish-vinegar-peanuts', name: '老醋花生', category: '家常菜', kcalPer100g: 465, proteinPer100g: 16.5, carbsPer100g: 24.0, fatPer100g: 33.5, unitName: '份', unitGrams: 80 },
    { id: 'food-dish-seaweed-egg-soup', name: '紫菜蛋花汤', category: '家常菜', kcalPer100g: 22, proteinPer100g: 1.6, carbsPer100g: 1.2, fatPer100g: 1.2, unitName: '碗', unitGrams: 250 },
    { id: 'food-dish-tomato-egg-soup', name: '西红柿鸡蛋汤', category: '家常菜', kcalPer100g: 28, proteinPer100g: 1.5, carbsPer100g: 2.4, fatPer100g: 1.4, unitName: '碗', unitGrams: 250 },
    { id: 'food-dish-wintermelon-rib-soup', name: '冬瓜排骨汤（连汤带肉）', category: '家常菜', kcalPer100g: 46, proteinPer100g: 3.5, carbsPer100g: 2.0, fatPer100g: 2.7, unitName: '碗', unitGrams: 300 },
    { id: 'food-dish-lotus-rib-soup', name: '莲藕排骨汤（连汤带肉）', category: '家常菜', kcalPer100g: 68, proteinPer100g: 4.2, carbsPer100g: 5.5, fatPer100g: 3.2, unitName: '碗', unitGrams: 300 },
    { id: 'food-dish-mushroom-chicken-soup', name: '菌菇鸡汤（去浮油带肉）', category: '家常菜', kcalPer100g: 55, proteinPer100g: 5.8, carbsPer100g: 2.0, fatPer100g: 2.6, unitName: '碗', unitGrams: 300 },
    { id: 'food-dish-borscht', name: '罗宋汤（牛肉蔬菜汤）', category: '家常菜', kcalPer100g: 58, proteinPer100g: 3.5, carbsPer100g: 5.8, fatPer100g: 2.2, unitName: '碗', unitGrams: 280 },

    // ==================== 3. 肉蛋奶（46 项，严格区分生/熟与可食部） ====================
    { id: 'food-chicken-raw', name: '鸡胸肉（生）', category: '肉蛋奶', kcalPer100g: 120, proteinPer100g: 22.5, carbsPer100g: 0.0, fatPer100g: 2.6, unitName: '块', unitGrams: 150 },
    { id: 'food-chicken-cooked', name: '水煮/煎鸡胸肉（熟）', category: '肉蛋奶', kcalPer100g: 165, proteinPer100g: 31.0, carbsPer100g: 0.0, fatPer100g: 3.6, unitName: '块', unitGrams: 120 },
    { id: 'food-chicken-thigh-raw', name: '鸡腿肉（生，去皮去骨）', category: '肉蛋奶', kcalPer100g: 121, proteinPer100g: 19.7, carbsPer100g: 0.0, fatPer100g: 4.1, unitName: '块', unitGrams: 110 },
    { id: 'food-chicken-thigh', name: '去皮去骨鸡腿肉（熟净肉）', category: '肉蛋奶', kcalPer100g: 177, proteinPer100g: 24.4, carbsPer100g: 0.0, fatPer100g: 8.0, unitName: '只净肉', unitGrams: 80 },
    { id: 'food-chicken-drumstick-cooked', name: '卤/烤琵琶腿（带皮可食部）', category: '肉蛋奶', kcalPer100g: 216, proteinPer100g: 23.1, carbsPer100g: 0.0, fatPer100g: 13.5, unitName: '只（可食部）', unitGrams: 70 },
    { id: 'food-chicken-wing-cooked', name: '烤/卤鸡翅中（带皮可食部）', category: '肉蛋奶', kcalPer100g: 254, proteinPer100g: 22.8, carbsPer100g: 0.0, fatPer100g: 17.5, unitName: '只（可食部）', unitGrams: 35 },
    { id: 'food-chicken-gizzard', name: '卤鸡胗（熟）', category: '肉蛋奶', kcalPer100g: 146, proteinPer100g: 27.2, carbsPer100g: 0.5, fatPer100g: 3.6, unitName: '份', unitGrams: 100 },
    { id: 'food-duck-breast-cooked', name: '卤鸭胸/酱鸭（去皮熟）', category: '肉蛋奶', kcalPer100g: 140, proteinPer100g: 23.5, carbsPer100g: 0.0, fatPer100g: 4.5, unitName: '份', unitGrams: 100 },
    { id: 'food-duck-blood', name: '鸭血（熟，火锅/汤用）', category: '肉蛋奶', kcalPer100g: 55, proteinPer100g: 12.5, carbsPer100g: 0.2, fatPer100g: 0.4, unitName: '份', unitGrams: 150 },
    { id: 'food-beef-lean-raw', name: '瘦牛腱/牛里脊（生）', category: '肉蛋奶', kcalPer100g: 125, proteinPer100g: 21.3, carbsPer100g: 0.2, fatPer100g: 4.2, unitName: '份', unitGrams: 120 },
    { id: 'food-beef-lean-cooked', name: '卤牛腱/煎瘦牛排（熟）', category: '肉蛋奶', kcalPer100g: 188, proteinPer100g: 29.0, carbsPer100g: 0.0, fatPer100g: 7.5, unitName: '份', unitGrams: 100 },
    { id: 'food-beef-sirloin-cooked', name: '西冷/眼肉牛排（煎熟）', category: '肉蛋奶', kcalPer100g: 245, proteinPer100g: 26.5, carbsPer100g: 0.0, fatPer100g: 15.0, unitName: '块', unitGrams: 150 },
    { id: 'food-beef-brisket-raw', name: '牛腩（生，肥瘦相间）', category: '肉蛋奶', kcalPer100g: 215, proteinPer100g: 18.5, carbsPer100g: 0.0, fatPer100g: 15.5, unitName: '份', unitGrams: 120 },
    { id: 'food-beef-slice-fatty', name: '肥牛卷（生，火锅用）', category: '肉蛋奶', kcalPer100g: 278, proteinPer100g: 16.5, carbsPer100g: 0.0, fatPer100g: 23.5, unitName: '盘', unitGrams: 150 },
    { id: 'food-pork-tenderloin-raw', name: '猪里脊肉（生）', category: '肉蛋奶', kcalPer100g: 118, proteinPer100g: 21.0, carbsPer100g: 0.0, fatPer100g: 3.5, unitName: '份', unitGrams: 120 },
    { id: 'food-pork-tenderloin', name: '猪里脊肉（熟）', category: '肉蛋奶', kcalPer100g: 143, proteinPer100g: 26.2, carbsPer100g: 0.0, fatPer100g: 3.5, unitName: '份', unitGrams: 100 },
    { id: 'food-pork-lean-raw', name: '猪瘦肉/后腿肉（生）', category: '肉蛋奶', kcalPer100g: 143, proteinPer100g: 20.3, carbsPer100g: 0.0, fatPer100g: 6.2, unitName: '份', unitGrams: 120 },
    { id: 'food-pork-belly-raw', name: '猪五花肉（生）', category: '肉蛋奶', kcalPer100g: 349, proteinPer100g: 14.0, carbsPer100g: 0.0, fatPer100g: 32.5, unitName: '份', unitGrams: 100 },
    { id: 'food-pork-liver-cooked', name: '卤猪肝（熟）', category: '肉蛋奶', kcalPer100g: 165, proteinPer100g: 24.5, carbsPer100g: 4.0, fatPer100g: 5.5, unitName: '份', unitGrams: 80 },
    { id: 'food-pork-tripe-cooked', name: '卤猪肚（熟）', category: '肉蛋奶', kcalPer100g: 132, proteinPer100g: 18.0, carbsPer100g: 0.5, fatPer100g: 6.2, unitName: '份', unitGrams: 100 },
    { id: 'food-lamb-lean-raw', name: '瘦羊肉片（生，火锅用）', category: '肉蛋奶', kcalPer100g: 176, proteinPer100g: 19.5, carbsPer100g: 0.0, fatPer100g: 10.8, unitName: '盘', unitGrams: 150 },
    { id: 'food-lamb-chop-cooked', name: '烤羊排/羊腿肉（去骨可食部）', category: '肉蛋奶', kcalPer100g: 268, proteinPer100g: 24.0, carbsPer100g: 0.0, fatPer100g: 18.8, unitName: '份（可食部）', unitGrams: 100 },
    { id: 'food-chinese-sausage', name: '广式腊肠/香肠', category: '肉蛋奶', kcalPer100g: 468, proteinPer100g: 18.5, carbsPer100g: 11.5, fatPer100g: 38.5, unitName: '根', unitGrams: 50 },
    { id: 'food-luncheon-meat', name: '午餐肉罐头', category: '肉蛋奶', kcalPer100g: 242, proteinPer100g: 12.5, carbsPer100g: 6.5, fatPer100g: 18.5, unitName: '2片', unitGrams: 60 },
    { id: 'food-bacon', name: '烟熏培根（熟）', category: '肉蛋奶', kcalPer100g: 380, proteinPer100g: 24.0, carbsPer100g: 1.5, fatPer100g: 31.0, unitName: '2片', unitGrams: 35 },
    { id: 'food-chicken-sausage-fit', name: '低脂即食鸡胸肉肠', category: '肉蛋奶', kcalPer100g: 125, proteinPer100g: 21.5, carbsPer100g: 4.5, fatPer100g: 2.2, unitName: '根', unitGrams: 50 },
    { id: 'food-ham-sausage', name: '普通淀粉火腿肠', category: '肉蛋奶', kcalPer100g: 212, proteinPer100g: 10.5, carbsPer100g: 14.0, fatPer100g: 12.5, unitName: '根', unitGrams: 50 },
    { id: 'food-egg-boiled', name: '水煮全蛋（熟）', category: '肉蛋奶', kcalPer100g: 155, proteinPer100g: 12.6, carbsPer100g: 1.1, fatPer100g: 10.6, unitName: '个', unitGrams: 50 },
    { id: 'food-egg-white', name: '水煮鸡蛋白（熟）', category: '肉蛋奶', kcalPer100g: 52, proteinPer100g: 11.0, carbsPer100g: 0.7, fatPer100g: 0.2, unitName: '个', unitGrams: 33 },
    { id: 'food-egg-fried', name: '煎荷包蛋（少油熟）', category: '肉蛋奶', kcalPer100g: 196, proteinPer100g: 13.6, carbsPer100g: 0.8, fatPer100g: 15.0, unitName: '个', unitGrams: 50 },
    { id: 'food-tea-egg', name: '茶叶蛋/卤蛋（熟）', category: '肉蛋奶', kcalPer100g: 155, proteinPer100g: 12.6, carbsPer100g: 1.2, fatPer100g: 10.5, unitName: '个', unitGrams: 50 },
    { id: 'food-steamed-egg', name: '鸡蛋羹/蒸水蛋（熟）', category: '肉蛋奶', kcalPer100g: 68, proteinPer100g: 5.5, carbsPer100g: 0.8, fatPer100g: 4.8, unitName: '碗', unitGrams: 150 },
    { id: 'food-salted-duck-egg', name: '咸鸭蛋（熟，去壳可食部）', category: '肉蛋奶', kcalPer100g: 190, proteinPer100g: 12.7, carbsPer100g: 4.5, fatPer100g: 13.5, unitName: '个', unitGrams: 60 },
    { id: 'food-quail-egg', name: '水煮鹌鹑蛋（熟，去壳）', category: '肉蛋奶', kcalPer100g: 158, proteinPer100g: 13.1, carbsPer100g: 0.4, fatPer100g: 11.1, unitName: '5个', unitGrams: 50 },
    { id: 'food-century-egg', name: '皮蛋/松花蛋（去壳）', category: '肉蛋奶', kcalPer100g: 171, proteinPer100g: 14.2, carbsPer100g: 4.5, fatPer100g: 10.7, unitName: '个', unitGrams: 60 },
    { id: 'food-shrimp-cooked', name: '白灼虾仁（熟）', category: '肉蛋奶', kcalPer100g: 99, proteinPer100g: 21.0, carbsPer100g: 0.2, fatPer100g: 1.1, unitName: '份', unitGrams: 120 },
    { id: 'food-basa-fish', name: '清蒸巴沙鱼/龙利鱼（熟）', category: '肉蛋奶', kcalPer100g: 92, proteinPer100g: 17.5, carbsPer100g: 0.0, fatPer100g: 2.2, unitName: '块', unitGrams: 150 },
    { id: 'food-salmon-raw', name: '三文鱼（生）', category: '肉蛋奶', kcalPer100g: 208, proteinPer100g: 20.4, carbsPer100g: 0.0, fatPer100g: 13.4, unitName: '块', unitGrams: 100 },
    { id: 'food-cod-raw', name: '真鳕鱼（生）', category: '肉蛋奶', kcalPer100g: 82, proteinPer100g: 17.8, carbsPer100g: 0.0, fatPer100g: 0.7, unitName: '块', unitGrams: 120 },
    { id: 'food-tuna-water', name: '水浸金枪鱼罐头（沥干）', category: '肉蛋奶', kcalPer100g: 116, proteinPer100g: 25.5, carbsPer100g: 0.0, fatPer100g: 0.8, unitName: '罐', unitGrams: 120 },
    { id: 'food-squid-raw', name: '鲜鱿鱼/墨鱼（生）', category: '肉蛋奶', kcalPer100g: 92, proteinPer100g: 15.6, carbsPer100g: 3.1, fatPer100g: 1.4, unitName: '份', unitGrams: 120 },
    { id: 'food-oyster-raw', name: '生蚝/牡蛎肉（去壳生）', category: '肉蛋奶', kcalPer100g: 68, proteinPer100g: 7.1, carbsPer100g: 3.9, fatPer100g: 2.5, unitName: '份（去壳）', unitGrams: 100 },
    { id: 'food-milk-skim', name: '脱脂纯牛奶', category: '肉蛋奶', kcalPer100g: 35, proteinPer100g: 3.4, carbsPer100g: 5.0, fatPer100g: 0.2, unitName: '盒', unitGrams: 250 },
    { id: 'food-milk-lowfat', name: '低脂纯牛奶', category: '肉蛋奶', kcalPer100g: 46, proteinPer100g: 3.3, carbsPer100g: 4.9, fatPer100g: 1.5, unitName: '盒', unitGrams: 250 },
    { id: 'food-milk-whole', name: '全脂纯牛奶', category: '肉蛋奶', kcalPer100g: 62, proteinPer100g: 3.2, carbsPer100g: 4.8, fatPer100g: 3.5, unitName: '盒', unitGrams: 250 },
    { id: 'food-greek-yogurt', name: '无糖希腊酸奶', category: '肉蛋奶', kcalPer100g: 73, proteinPer100g: 9.0, carbsPer100g: 4.0, fatPer100g: 2.2, unitName: '杯', unitGrams: 150 },
    { id: 'food-yogurt-sweet', name: '普通风味酸奶（含糖）', category: '肉蛋奶', kcalPer100g: 88, proteinPer100g: 2.8, carbsPer100g: 12.5, fatPer100g: 3.0, unitName: '杯', unitGrams: 150 },
    { id: 'food-cheese-slice', name: '芝士片/切达奶酪片', category: '肉蛋奶', kcalPer100g: 328, proteinPer100g: 18.0, carbsPer100g: 5.0, fatPer100g: 26.0, unitName: '片', unitGrams: 18 },

    // ==================== 4. 蔬果（56 项） ====================
    // 蔬菜
    { id: 'food-broccoli', name: '水煮西兰花（熟）', category: '蔬果', kcalPer100g: 35, proteinPer100g: 2.4, carbsPer100g: 7.2, fatPer100g: 0.4, unitName: '份', unitGrams: 150 },
    { id: 'food-lettuce', name: '清炒生菜/青菜（熟）', category: '蔬果', kcalPer100g: 42, proteinPer100g: 1.5, carbsPer100g: 3.2, fatPer100g: 2.6, unitName: '份', unitGrams: 150 },
    { id: 'food-spinach', name: '白灼菠菜（熟）', category: '蔬果', kcalPer100g: 28, proteinPer100g: 2.9, carbsPer100g: 3.8, fatPer100g: 0.3, unitName: '份', unitGrams: 150 },
    { id: 'food-napa-cabbage', name: '大白菜（生）', category: '蔬果', kcalPer100g: 16, proteinPer100g: 1.5, carbsPer100g: 3.2, fatPer100g: 0.2, unitName: '份', unitGrams: 200 },
    { id: 'food-bokchoy', name: '小白菜/上海青（生）', category: '蔬果', kcalPer100g: 15, proteinPer100g: 1.5, carbsPer100g: 2.7, fatPer100g: 0.3, unitName: '份', unitGrams: 180 },
    { id: 'food-romaine', name: '油麦菜（生）', category: '蔬果', kcalPer100g: 17, proteinPer100g: 1.4, carbsPer100g: 3.3, fatPer100g: 0.3, unitName: '份', unitGrams: 180 },
    { id: 'food-water-spinach', name: '空心菜（生）', category: '蔬果', kcalPer100g: 20, proteinPer100g: 2.2, carbsPer100g: 3.6, fatPer100g: 0.3, unitName: '份', unitGrams: 180 },
    { id: 'food-celery', name: '西芹/芹菜（生）', category: '蔬果', kcalPer100g: 16, proteinPer100g: 0.8, carbsPer100g: 3.0, fatPer100g: 0.2, unitName: '份', unitGrams: 150 },
    { id: 'food-bell-pepper', name: '青椒/彩椒（生）', category: '蔬果', kcalPer100g: 22, proteinPer100g: 1.0, carbsPer100g: 4.6, fatPer100g: 0.2, unitName: '个', unitGrams: 120 },
    { id: 'food-eggplant-raw', name: '紫皮茄子（生）', category: '蔬果', kcalPer100g: 25, proteinPer100g: 1.0, carbsPer100g: 5.9, fatPer100g: 0.2, unitName: '根', unitGrams: 200 },
    { id: 'food-zucchini-raw', name: '西葫芦（生）', category: '蔬果', kcalPer100g: 17, proteinPer100g: 1.2, carbsPer100g: 3.1, fatPer100g: 0.3, unitName: '半根', unitGrams: 180 },
    { id: 'food-luffa-raw', name: '丝瓜（生）', category: '蔬果', kcalPer100g: 20, proteinPer100g: 1.0, carbsPer100g: 4.2, fatPer100g: 0.2, unitName: '根', unitGrams: 200 },
    { id: 'food-bitter-gourd', name: '苦瓜（生）', category: '蔬果', kcalPer100g: 19, proteinPer100g: 1.0, carbsPer100g: 4.0, fatPer100g: 0.1, unitName: '半根', unitGrams: 150 },
    { id: 'food-green-beans', name: '四季豆/豆角（生）', category: '蔬果', kcalPer100g: 31, proteinPer100g: 1.8, carbsPer100g: 7.0, fatPer100g: 0.2, unitName: '份', unitGrams: 150 },
    { id: 'food-bean-sprouts', name: '绿豆芽/黄豆芽（生）', category: '蔬果', kcalPer100g: 28, proteinPer100g: 3.0, carbsPer100g: 4.5, fatPer100g: 0.2, unitName: '份', unitGrams: 150 },
    { id: 'food-onion-raw', name: '洋葱（生）', category: '蔬果', kcalPer100g: 40, proteinPer100g: 1.1, carbsPer100g: 9.3, fatPer100g: 0.1, unitName: '半个', unitGrams: 120 },
    { id: 'food-cauliflower-raw', name: '花菜/菜花（生）', category: '蔬果', kcalPer100g: 25, proteinPer100g: 1.9, carbsPer100g: 5.0, fatPer100g: 0.3, unitName: '份', unitGrams: 150 },
    { id: 'food-cabbage-raw', name: '包菜/圆白菜（生）', category: '蔬果', kcalPer100g: 25, proteinPer100g: 1.3, carbsPer100g: 5.8, fatPer100g: 0.1, unitName: '份', unitGrams: 150 },
    { id: 'food-bamboo-shoots', name: '春笋/冬笋（去壳生）', category: '蔬果', kcalPer100g: 27, proteinPer100g: 2.6, carbsPer100g: 5.2, fatPer100g: 0.3, unitName: '份', unitGrams: 150 },
    { id: 'food-kelp-soaked', name: '海带（水发）', category: '蔬果', kcalPer100g: 17, proteinPer100g: 1.2, carbsPer100g: 3.0, fatPer100g: 0.1, unitName: '份', unitGrams: 150 },
    { id: 'food-shiitake-fresh', name: '鲜香菇（生）', category: '蔬果', kcalPer100g: 34, proteinPer100g: 2.2, carbsPer100g: 6.8, fatPer100g: 0.5, unitName: '份', unitGrams: 100 },
    { id: 'food-cucumber', name: '黄瓜（生）', category: '蔬果', kcalPer100g: 16, proteinPer100g: 0.8, carbsPer100g: 3.2, fatPer100g: 0.2, unitName: '根', unitGrams: 180 },
    { id: 'food-tomato', name: '番茄/西红柿（生）', category: '蔬果', kcalPer100g: 18, proteinPer100g: 0.9, carbsPer100g: 3.9, fatPer100g: 0.2, unitName: '个', unitGrams: 150 },
    { id: 'food-cherry-tomato', name: '圣女果/小番茄（生）', category: '蔬果', kcalPer100g: 25, proteinPer100g: 1.0, carbsPer100g: 5.4, fatPer100g: 0.2, unitName: '份', unitGrams: 150 },
    { id: 'food-carrot', name: '胡萝卜（生）', category: '蔬果', kcalPer100g: 41, proteinPer100g: 0.9, carbsPer100g: 9.6, fatPer100g: 0.2, unitName: '根', unitGrams: 100 },
    { id: 'food-daikon', name: '白萝卜（生）', category: '蔬果', kcalPer100g: 18, proteinPer100g: 0.7, carbsPer100g: 4.0, fatPer100g: 0.1, unitName: '份', unitGrams: 150 },
    { id: 'food-winter-melon', name: '冬瓜（生）', category: '蔬果', kcalPer100g: 12, proteinPer100g: 0.4, carbsPer100g: 2.6, fatPer100g: 0.2, unitName: '份', unitGrams: 200 },
    { id: 'food-lotus-root', name: '莲藕（生）', category: '蔬果', kcalPer100g: 74, proteinPer100g: 2.0, carbsPer100g: 16.4, fatPer100g: 0.1, unitName: '节', unitGrams: 150 },
    { id: 'food-mushroom', name: '清炒口蘑/杏鲍菇（熟）', category: '蔬果', kcalPer100g: 48, proteinPer100g: 3.1, carbsPer100g: 5.5, fatPer100g: 1.8, unitName: '份', unitGrams: 150 },
    { id: 'food-enoki', name: '金针菇（生）', category: '蔬果', kcalPer100g: 32, proteinPer100g: 2.4, carbsPer100g: 6.0, fatPer100g: 0.4, unitName: '把', unitGrams: 100 },
    { id: 'food-woodear', name: '黑木耳（水发）', category: '蔬果', kcalPer100g: 27, proteinPer100g: 1.5, carbsPer100g: 6.0, fatPer100g: 0.2, unitName: '份', unitGrams: 100 },
    // 水果
    { id: 'food-banana', name: '香蕉（去皮可食部）', category: '蔬果', kcalPer100g: 89, proteinPer100g: 1.1, carbsPer100g: 22.8, fatPer100g: 0.3, unitName: '根（去皮）', unitGrams: 100 },
    { id: 'food-apple', name: '苹果（生）', category: '蔬果', kcalPer100g: 52, proteinPer100g: 0.3, carbsPer100g: 13.8, fatPer100g: 0.2, unitName: '个', unitGrams: 180 },
    { id: 'food-blueberry', name: '蓝莓（生）', category: '蔬果', kcalPer100g: 57, proteinPer100g: 0.7, carbsPer100g: 14.5, fatPer100g: 0.3, unitName: '盒', unitGrams: 125 },
    { id: 'food-orange', name: '橙子/橘子（去皮可食部）', category: '蔬果', kcalPer100g: 47, proteinPer100g: 0.9, carbsPer100g: 11.8, fatPer100g: 0.1, unitName: '个（去皮）', unitGrams: 140 },
    { id: 'food-avocado', name: '牛油果（去核可食部）', category: '蔬果', kcalPer100g: 160, proteinPer100g: 2.0, carbsPer100g: 8.5, fatPer100g: 14.7, unitName: '半个', unitGrams: 75 },
    { id: 'food-strawberry', name: '草莓（生）', category: '蔬果', kcalPer100g: 32, proteinPer100g: 0.7, carbsPer100g: 7.7, fatPer100g: 0.3, unitName: '份', unitGrams: 150 },
    { id: 'food-kiwi', name: '猕猴桃/奇异果（去皮）', category: '蔬果', kcalPer100g: 61, proteinPer100g: 1.1, carbsPer100g: 14.7, fatPer100g: 0.5, unitName: '个', unitGrams: 80 },
    { id: 'food-watermelon', name: '西瓜（去皮可食部）', category: '蔬果', kcalPer100g: 30, proteinPer100g: 0.6, carbsPer100g: 7.6, fatPer100g: 0.2, unitName: '块（去皮）', unitGrams: 200 },
    { id: 'food-grape', name: '葡萄/提子（生）', category: '蔬果', kcalPer100g: 69, proteinPer100g: 0.7, carbsPer100g: 18.1, fatPer100g: 0.2, unitName: '串（小）', unitGrams: 150 },
    { id: 'food-pear', name: '梨/雪梨（生）', category: '蔬果', kcalPer100g: 51, proteinPer100g: 0.4, carbsPer100g: 13.3, fatPer100g: 0.1, unitName: '个', unitGrams: 200 },
    { id: 'food-dragonfruit', name: '火龙果（去皮可食部）', category: '蔬果', kcalPer100g: 55, proteinPer100g: 1.1, carbsPer100g: 13.3, fatPer100g: 0.2, unitName: '半个', unitGrams: 150 },
    { id: 'food-mango', name: '芒果（去皮核可食部）', category: '蔬果', kcalPer100g: 60, proteinPer100g: 0.8, carbsPer100g: 15.0, fatPer100g: 0.4, unitName: '个（可食部）', unitGrams: 150 },
    { id: 'food-pomelo', name: '柚子（去皮可食部）', category: '蔬果', kcalPer100g: 41, proteinPer100g: 0.8, carbsPer100g: 9.5, fatPer100g: 0.2, unitName: '2瓣', unitGrams: 150 },
    { id: 'food-peach', name: '水蜜桃/油桃（去核可食部）', category: '蔬果', kcalPer100g: 42, proteinPer100g: 0.9, carbsPer100g: 10.1, fatPer100g: 0.2, unitName: '个', unitGrams: 160 },
    { id: 'food-cherry', name: '樱桃/车厘子（去核可食部）', category: '蔬果', kcalPer100g: 63, proteinPer100g: 1.1, carbsPer100g: 16.0, fatPer100g: 0.2, unitName: '份（约15颗）', unitGrams: 120 },
    { id: 'food-lychee', name: '荔枝（去皮核可食部）', category: '蔬果', kcalPer100g: 66, proteinPer100g: 0.8, carbsPer100g: 16.5, fatPer100g: 0.4, unitName: '10颗（可食部）', unitGrams: 120 },
    { id: 'food-longan', name: '龙眼/鲜桂圆（去皮核可食部）', category: '蔬果', kcalPer100g: 60, proteinPer100g: 1.3, carbsPer100g: 15.1, fatPer100g: 0.1, unitName: '10颗（可食部）', unitGrams: 100 },
    { id: 'food-durian', name: '榴莲（去核可食部）', category: '蔬果', kcalPer100g: 147, proteinPer100g: 1.5, carbsPer100g: 27.1, fatPer100g: 5.3, unitName: '1房（可食部）', unitGrams: 100 },
    { id: 'food-pineapple', name: '菠萝/凤梨（去皮可食部）', category: '蔬果', kcalPer100g: 50, proteinPer100g: 0.5, carbsPer100g: 13.1, fatPer100g: 0.1, unitName: '份', unitGrams: 150 },
    { id: 'food-cantaloupe', name: '哈密瓜/甜瓜（去皮可食部）', category: '蔬果', kcalPer100g: 34, proteinPer100g: 0.8, carbsPer100g: 8.2, fatPer100g: 0.2, unitName: '块（去皮）', unitGrams: 200 },
    { id: 'food-papaya', name: '木瓜（去皮籽可食部）', category: '蔬果', kcalPer100g: 43, proteinPer100g: 0.5, carbsPer100g: 10.8, fatPer100g: 0.3, unitName: '半个', unitGrams: 200 },
    { id: 'food-pomegranate', name: '石榴（可食籽）', category: '蔬果', kcalPer100g: 83, proteinPer100g: 1.7, carbsPer100g: 18.7, fatPer100g: 1.2, unitName: '半个（籽）', unitGrams: 100 },
    { id: 'food-persimmon', name: '柿子（去皮可食部）', category: '蔬果', kcalPer100g: 70, proteinPer100g: 0.6, carbsPer100g: 18.6, fatPer100g: 0.2, unitName: '个', unitGrams: 150 },
    { id: 'food-fresh-jujube', name: '鲜冬枣（去核可食部）', category: '蔬果', kcalPer100g: 105, proteinPer100g: 1.2, carbsPer100g: 25.0, fatPer100g: 0.2, unitName: '6颗', unitGrams: 100 },
    { id: 'food-plum', name: '李子/西梅（鲜，去核）', category: '蔬果', kcalPer100g: 46, proteinPer100g: 0.7, carbsPer100g: 11.4, fatPer100g: 0.3, unitName: '3个', unitGrams: 120 },

    // ==================== 5. 豆制品与杂豆（15 项） ====================
    { id: 'food-tofu', name: '北豆腐/老豆腐（生）', category: '豆制品', kcalPer100g: 98, proteinPer100g: 12.2, carbsPer100g: 1.5, fatPer100g: 4.8, unitName: '块', unitGrams: 150 },
    { id: 'food-tofu-soft', name: '南豆腐/嫩豆腐（生）', category: '豆制品', kcalPer100g: 61, proteinPer100g: 6.2, carbsPer100g: 2.0, fatPer100g: 2.9, unitName: '块', unitGrams: 200 },
    { id: 'food-tofu-silk', name: '内酯豆腐（生）', category: '豆制品', kcalPer100g: 50, proteinPer100g: 5.0, carbsPer100g: 2.5, fatPer100g: 2.2, unitName: '盒', unitGrams: 300 },
    { id: 'food-soymilk', name: '无糖纯豆浆', category: '豆制品', kcalPer100g: 31, proteinPer100g: 3.0, carbsPer100g: 1.5, fatPer100g: 1.6, unitName: '杯', unitGrams: 300 },
    { id: 'food-soymilk-sweet', name: '甜豆浆（含糖）', category: '豆制品', kcalPer100g: 56, proteinPer100g: 2.8, carbsPer100g: 8.2, fatPer100g: 1.4, unitName: '杯', unitGrams: 300 },
    { id: 'food-edamame', name: '水煮毛豆仁（熟）', category: '豆制品', kcalPer100g: 122, proteinPer100g: 11.9, carbsPer100g: 9.9, fatPer100g: 5.2, unitName: '份', unitGrams: 100 },
    { id: 'food-tofu-skin', name: '千张/百叶/豆腐皮（生）', category: '豆制品', kcalPer100g: 244, proteinPer100g: 24.5, carbsPer100g: 6.5, fatPer100g: 13.5, unitName: '份', unitGrams: 80 },
    { id: 'food-dried-tofu', name: '五香豆腐干（熟）', category: '豆制品', kcalPer100g: 140, proteinPer100g: 16.2, carbsPer100g: 4.9, fatPer100g: 6.3, unitName: '块', unitGrams: 50 },
    { id: 'food-yuba-soaked', name: '腐竹（泡发熟）', category: '豆制品', kcalPer100g: 155, proteinPer100g: 15.0, carbsPer100g: 7.0, fatPer100g: 7.5, unitName: '份', unitGrams: 100 },
    { id: 'food-fried-tofu', name: '油豆腐/豆泡', category: '豆制品', kcalPer100g: 244, proteinPer100g: 17.2, carbsPer100g: 4.5, fatPer100g: 17.6, unitName: '份', unitGrams: 60 },
    { id: 'food-suji', name: '素鸡（熟）', category: '豆制品', kcalPer100g: 192, proteinPer100g: 16.0, carbsPer100g: 7.2, fatPer100g: 11.0, unitName: '份', unitGrams: 100 },
    { id: 'food-natto', name: '纳豆（熟）', category: '豆制品', kcalPer100g: 212, proteinPer100g: 17.7, carbsPer100g: 14.4, fatPer100g: 11.0, unitName: '盒', unitGrams: 45 },
    { id: 'food-chickpeas-cooked', name: '鹰嘴豆（煮熟）', category: '豆制品', kcalPer100g: 164, proteinPer100g: 8.9, carbsPer100g: 27.4, fatPer100g: 2.6, unitName: '份', unitGrams: 100 },
    { id: 'food-black-beans-cooked', name: '黑豆/芸豆（煮熟）', category: '豆制品', kcalPer100g: 132, proteinPer100g: 8.9, carbsPer100g: 23.7, fatPer100g: 0.5, unitName: '份', unitGrams: 100 },
    { id: 'food-mung-bean-soup', name: '绿豆汤（无糖带豆）', category: '豆制品', kcalPer100g: 45, proteinPer100g: 2.8, carbsPer100g: 8.0, fatPer100g: 0.2, unitName: '碗', unitGrams: 250 },

    // ==================== 6. 快餐外卖与中式早点（48 项） ====================
    { id: 'food-poke-bowl', name: '轻食鸡胸谷物沙拉碗（含酱）', category: '快餐外卖', kcalPer100g: 128, proteinPer100g: 10.5, carbsPer100g: 13.5, fatPer100g: 3.8, unitName: '份', unitGrams: 400 },
    { id: 'food-subway-chicken', name: '全麦烤鸡胸三明治（赛百味）', category: '快餐外卖', kcalPer100g: 158, proteinPer100g: 11.2, carbsPer100g: 21.5, fatPer100g: 2.8, unitName: '6英寸', unitGrams: 230 },
    { id: 'food-subway-turkey', name: '全麦火鸡胸三明治（赛百味）', category: '快餐外卖', kcalPer100g: 145, proteinPer100g: 9.2, carbsPer100g: 21.0, fatPer100g: 2.4, unitName: '6英寸', unitGrams: 220 },
    { id: 'food-beef-noodle', name: '兰州牛肉拉面（带汤）', category: '快餐外卖', kcalPer100g: 115, proteinPer100g: 5.2, carbsPer100g: 18.0, fatPer100g: 2.4, unitName: '碗', unitGrams: 550 },
    { id: 'food-dumpling', name: '猪肉白菜水饺（熟）', category: '快餐外卖', kcalPer100g: 218, proteinPer100g: 8.5, carbsPer100g: 27.5, fatPer100g: 8.2, unitName: '10个', unitGrams: 200 },
    { id: 'food-wonton', name: '鲜肉小馄饨/云吞（熟，不含汤）', category: '快餐外卖', kcalPer100g: 205, proteinPer100g: 9.2, carbsPer100g: 26.0, fatPer100g: 7.2, unitName: '碗（净重）', unitGrams: 180 },
    { id: 'food-malatang-light', name: '清汤麻辣烫（荤素均衡）', category: '快餐外卖', kcalPer100g: 95, proteinPer100g: 6.8, carbsPer100g: 8.0, fatPer100g: 4.0, unitName: '碗', unitGrams: 500 },
    { id: 'food-malaxiangguo', name: '麻辣香锅（荤素均衡）', category: '快餐外卖', kcalPer100g: 188, proteinPer100g: 9.5, carbsPer100g: 8.0, fatPer100g: 13.2, unitName: '份', unitGrams: 350 },
    { id: 'food-baozi-pork', name: '猪肉大葱包子（熟）', category: '快餐外卖', kcalPer100g: 232, proteinPer100g: 7.8, carbsPer100g: 31.5, fatPer100g: 8.4, unitName: '个', unitGrams: 80 },
    { id: 'food-baozi-veg', name: '素菜香菇包子（熟）', category: '快餐外卖', kcalPer100g: 186, proteinPer100g: 5.5, carbsPer100g: 34.0, fatPer100g: 3.2, unitName: '个', unitGrams: 80 },
    { id: 'food-xiaolongbao', name: '鲜肉小笼包（熟）', category: '快餐外卖', kcalPer100g: 245, proteinPer100g: 9.2, carbsPer100g: 27.0, fatPer100g: 11.2, unitName: '笼（6个）', unitGrams: 180 },
    { id: 'food-youtiao', name: '炸油条', category: '快餐外卖', kcalPer100g: 388, proteinPer100g: 6.9, carbsPer100g: 50.1, fatPer100g: 17.6, unitName: '根', unitGrams: 60 },
    { id: 'food-jianbing', name: '煎饼果子（加蛋薄脆标准）', category: '快餐外卖', kcalPer100g: 225, proteinPer100g: 7.0, carbsPer100g: 28.5, fatPer100g: 9.2, unitName: '套', unitGrams: 240 },
    { id: 'food-changfen', name: '广式鲜虾/牛肉肠粉', category: '快餐外卖', kcalPer100g: 136, proteinPer100g: 5.2, carbsPer100g: 22.0, fatPer100g: 3.0, unitName: '份', unitGrams: 250 },
    { id: 'food-shaomai', name: '猪肉糯米烧麦（熟）', category: '快餐外卖', kcalPer100g: 238, proteinPer100g: 7.5, carbsPer100g: 36.5, fatPer100g: 6.8, unitName: '个', unitGrams: 50 },
    { id: 'food-charsiu-rice', name: '广式叉烧饭（含米饭青菜）', category: '快餐外卖', kcalPer100g: 200, proteinPer100g: 9.0, carbsPer100g: 23.0, fatPer100g: 8.0, unitName: '份', unitGrams: 400 },
    { id: 'food-roast-duck-rice', name: '广式烧鸭饭（含米饭青菜）', category: '快餐外卖', kcalPer100g: 205, proteinPer100g: 8.5, carbsPer100g: 21.0, fatPer100g: 9.6, unitName: '份', unitGrams: 400 },
    { id: 'food-pork-trotter-rice', name: '隆江猪脚饭（去骨含米饭）', category: '快餐外卖', kcalPer100g: 210, proteinPer100g: 8.5, carbsPer100g: 21.0, fatPer100g: 10.2, unitName: '份', unitGrams: 400 },
    { id: 'food-huangmenji-rice', name: '黄焖鸡米饭（含米饭套餐）', category: '快餐外卖', kcalPer100g: 150, proteinPer100g: 8.2, carbsPer100g: 17.5, fatPer100g: 5.2, unitName: '份', unitGrams: 500 },
    { id: 'food-luroufan', name: '台式卤肉饭（含米饭卤蛋）', category: '快餐外卖', kcalPer100g: 195, proteinPer100g: 7.5, carbsPer100g: 22.0, fatPer100g: 8.5, unitName: '碗', unitGrams: 350 },
    { id: 'food-claypot-rice', name: '广式腊味煲仔饭', category: '快餐外卖', kcalPer100g: 212, proteinPer100g: 7.2, carbsPer100g: 25.0, fatPer100g: 9.2, unitName: '煲', unitGrams: 400 },
    { id: 'food-gaijiaofan-pepper', name: '青椒肉丝盖浇饭', category: '快餐外卖', kcalPer100g: 152, proteinPer100g: 6.8, carbsPer100g: 19.5, fatPer100g: 5.2, unitName: '份', unitGrams: 420 },
    { id: 'food-gaijiaofan-tomato', name: '番茄炒蛋盖浇饭', category: '快餐外卖', kcalPer100g: 132, proteinPer100g: 4.2, carbsPer100g: 19.0, fatPer100g: 4.4, unitName: '份', unitGrams: 420 },
    { id: 'food-shaxian-dumpling', name: '沙县蒸饺（熟）', category: '快餐外卖', kcalPer100g: 226, proteinPer100g: 8.0, carbsPer100g: 31.0, fatPer100g: 7.8, unitName: '笼（8个）', unitGrams: 180 },
    { id: 'food-shaxian-noodle', name: '沙县拌面（含花生酱）', category: '快餐外卖', kcalPer100g: 192, proteinPer100g: 6.5, carbsPer100g: 28.0, fatPer100g: 6.0, unitName: '碗', unitGrams: 260 },
    { id: 'food-mixian', name: '过桥米线/酸辣粉（带配菜半汤）', category: '快餐外卖', kcalPer100g: 108, proteinPer100g: 4.0, carbsPer100g: 17.5, fatPer100g: 2.5, unitName: '碗', unitGrams: 450 },
    { id: 'food-luosifen', name: '柳州螺蛳粉（含配菜腐竹，沥半汤）', category: '快餐外卖', kcalPer100g: 145, proteinPer100g: 4.8, carbsPer100g: 20.5, fatPer100g: 4.8, unitName: '碗', unitGrams: 450 },
    { id: 'food-grilled-fish', name: '香辣烤鱼（去骨鱼肉，沥油）', category: '快餐外卖', kcalPer100g: 162, proteinPer100g: 16.5, carbsPer100g: 3.0, fatPer100g: 9.2, unitName: '份（鱼肉净重）', unitGrams: 200 },
    { id: 'food-lamb-skewer', name: '烧烤羊肉串（去签可食部）', category: '快餐外卖', kcalPer100g: 272, proteinPer100g: 21.0, carbsPer100g: 2.0, fatPer100g: 20.0, unitName: '5串（可食部）', unitGrams: 100 },
    { id: 'food-pork-skewer', name: '烧烤五花肉串（去签）', category: '快餐外卖', kcalPer100g: 358, proteinPer100g: 15.5, carbsPer100g: 2.0, fatPer100g: 32.0, unitName: '5串（可食部）', unitGrams: 100 },
    { id: 'food-peking-duck-wrap', name: '北京烤鸭卷饼（含鸭皮肉面饼酱）', category: '快餐外卖', kcalPer100g: 268, proteinPer100g: 14.5, carbsPer100g: 22.0, fatPer100g: 13.5, unitName: '2卷', unitGrams: 110 },
    { id: 'food-oden', name: '便利店关东煮（萝卜魔芋鸡蛋综合）', category: '快餐外卖', kcalPer100g: 68, proteinPer100g: 4.8, carbsPer100g: 6.5, fatPer100g: 2.5, unitName: '杯（4串）', unitGrams: 250 },
    { id: 'food-onigiri', name: '便利店三角饭团（金枪鱼/照烧鸡）', category: '快餐外卖', kcalPer100g: 175, proteinPer100g: 4.8, carbsPer100g: 30.5, fatPer100g: 3.6, unitName: '个', unitGrams: 110 },
    { id: 'food-convenience-sandwich', name: '便利店鸡肉火腿三明治', category: '快餐外卖', kcalPer100g: 228, proteinPer100g: 9.5, carbsPer100g: 25.0, fatPer100g: 10.0, unitName: '盒', unitGrams: 140 },
    { id: 'food-pizza-supreme', name: '必胜客超级至尊披萨', category: '快餐外卖', kcalPer100g: 252, proteinPer100g: 11.0, carbsPer100g: 28.5, fatPer100g: 10.5, unitName: '角（1/6）', unitGrams: 110 },
    { id: 'food-mcd-gc-burger', name: '麦当劳板烧鸡腿堡', category: '快餐外卖', kcalPer100g: 207, proteinPer100g: 11.7, carbsPer100g: 19.2, fatPer100g: 9.0, unitName: '个', unitGrams: 195 },
    { id: 'food-mcd-spicy-burger', name: '麦当劳麦辣鸡腿堡', category: '快餐外卖', kcalPer100g: 242, proteinPer100g: 11.7, carbsPer100g: 21.0, fatPer100g: 12.2, unitName: '个', unitGrams: 205 },
    { id: 'food-mcd-double-cheese', name: '麦当劳双层吉士汉堡', category: '快餐外卖', kcalPer100g: 268, proteinPer100g: 15.2, carbsPer100g: 20.5, fatPer100g: 13.8, unitName: '个', unitGrams: 165 },
    { id: 'food-mcd-nuggets', name: '麦当劳麦乐鸡（鸡块）', category: '快餐外卖', kcalPer100g: 278, proteinPer100g: 15.5, carbsPer100g: 17.5, fatPer100g: 16.2, unitName: '5块', unitGrams: 85 },
    { id: 'food-mcd-fries', name: '麦当劳炸薯条', category: '快餐外卖', kcalPer100g: 312, proteinPer100g: 3.4, carbsPer100g: 41.4, fatPer100g: 14.7, unitName: '中份', unitGrams: 110 },
    { id: 'food-kfc-zinger-burger', name: '肯德基香辣鸡腿堡', category: '快餐外卖', kcalPer100g: 250, proteinPer100g: 10.5, carbsPer100g: 22.9, fatPer100g: 11.9, unitName: '个', unitGrams: 210 },
    { id: 'food-kfc-original-chicken', name: '肯德基吮指原味鸡（可食部）', category: '快餐外卖', kcalPer100g: 281, proteinPer100g: 21.0, carbsPer100g: 11.4, fatPer100g: 16.2, unitName: '块（可食部）', unitGrams: 105 },
    { id: 'food-kfc-orleans-wings', name: '肯德基新奥尔良烤翅（可食部）', category: '快餐外卖', kcalPer100g: 240, proteinPer100g: 22.1, carbsPer100g: 6.8, fatPer100g: 13.8, unitName: '一对（可食部）', unitGrams: 100 },
    { id: 'food-kfc-twister', name: '肯德基老北京鸡肉卷', category: '快餐外卖', kcalPer100g: 245, proteinPer100g: 11.0, carbsPer100g: 24.5, fatPer100g: 11.5, unitName: '个', unitGrams: 185 },
    { id: 'food-kfc-egg-tart', name: '肯德基葡式蛋挞', category: '快餐外卖', kcalPer100g: 335, proteinPer100g: 5.5, carbsPer100g: 32.0, fatPer100g: 20.5, unitName: '个', unitGrams: 55 },
    { id: 'food-bk-whopper', name: '汉堡王皇堡', category: '快餐外卖', kcalPer100g: 238, proteinPer100g: 10.5, carbsPer100g: 18.2, fatPer100g: 13.8, unitName: '个', unitGrams: 270 },
    { id: 'food-sushi-salmon', name: '三文鱼手握寿司', category: '快餐外卖', kcalPer100g: 162, proteinPer100g: 8.5, carbsPer100g: 24.0, fatPer100g: 3.5, unitName: '贯', unitGrams: 35 },
    { id: 'food-gyudon', name: '日式肥牛饭/吉野家牛肉饭', category: '快餐外卖', kcalPer100g: 165, proteinPer100g: 7.2, carbsPer100g: 22.5, fatPer100g: 5.0, unitName: '中碗', unitGrams: 380 },

    // ==================== 7. 零食甜点（32 项，新增分类） ====================
    { id: 'food-snack-soda-cracker', name: '原味苏打饼干', category: '零食甜点', kcalPer100g: 428, proteinPer100g: 9.0, carbsPer100g: 71.0, fatPer100g: 12.0, unitName: '小包（3片）', unitGrams: 25 },
    { id: 'food-snack-digestive', name: '全麦消化饼干', category: '零食甜点', kcalPer100g: 472, proteinPer100g: 7.5, carbsPer100g: 64.0, fatPer100g: 20.5, unitName: '2片', unitGrams: 30 },
    { id: 'food-snack-oreo', name: '奥利奥夹心饼干', category: '零食甜点', kcalPer100g: 482, proteinPer100g: 5.0, carbsPer100g: 68.5, fatPer100g: 21.0, unitName: '3块', unitGrams: 33 },
    { id: 'food-snack-potato-chips', name: '原味油炸薯片', category: '零食甜点', kcalPer100g: 536, proteinPer100g: 6.5, carbsPer100g: 53.0, fatPer100g: 33.5, unitName: '小袋', unitGrams: 40 },
    { id: 'food-snack-rice-cracker', name: '旺旺雪饼/仙贝', category: '零食甜点', kcalPer100g: 455, proteinPer100g: 5.5, carbsPer100g: 76.0, fatPer100g: 14.5, unitName: '2片', unitGrams: 18 },
    { id: 'food-snack-dark-choc', name: '黑巧克力（70%以上可可）', category: '零食甜点', kcalPer100g: 565, proteinPer100g: 8.0, carbsPer100g: 36.0, fatPer100g: 43.0, unitName: '小块', unitGrams: 15 },
    { id: 'food-snack-milk-choc', name: '牛奶巧克力', category: '零食甜点', kcalPer100g: 535, proteinPer100g: 7.5, carbsPer100g: 59.0, fatPer100g: 30.0, unitName: '小块', unitGrams: 15 },
    { id: 'food-snack-cream-cake', name: '奶油蛋糕/水果蛋糕', category: '零食甜点', kcalPer100g: 348, proteinPer100g: 5.5, carbsPer100g: 42.0, fatPer100g: 17.5, unitName: '切块', unitGrams: 100 },
    { id: 'food-snack-cheesecake', name: '巴斯克/芝士蛋糕', category: '零食甜点', kcalPer100g: 356, proteinPer100g: 6.8, carbsPer100g: 26.5, fatPer100g: 24.8, unitName: '切块', unitGrams: 100 },
    { id: 'food-snack-tiramisu', name: '提拉米苏', category: '零食甜点', kcalPer100g: 318, proteinPer100g: 5.2, carbsPer100g: 30.0, fatPer100g: 19.5, unitName: '份', unitGrams: 100 },
    { id: 'food-snack-cream-puff', name: '奶油泡芙', category: '零食甜点', kcalPer100g: 325, proteinPer100g: 6.0, carbsPer100g: 28.0, fatPer100g: 21.0, unitName: '个', unitGrams: 50 },
    { id: 'food-snack-donut', name: '糖霜甜甜圈', category: '零食甜点', kcalPer100g: 412, proteinPer100g: 5.2, carbsPer100g: 50.0, fatPer100g: 21.5, unitName: '个', unitGrams: 65 },
    { id: 'food-snack-icecream', name: '奶油冰淇淋/雪糕', category: '零食甜点', kcalPer100g: 208, proteinPer100g: 3.5, carbsPer100g: 24.0, fatPer100g: 11.0, unitName: '支/球', unitGrams: 75 },
    { id: 'food-snack-popsicle', name: '果味冰棒/老冰棍', category: '零食甜点', kcalPer100g: 82, proteinPer100g: 0.2, carbsPer100g: 20.0, fatPer100g: 0.2, unitName: '支', unitGrams: 75 },
    { id: 'food-snack-pork-jerky', name: '靖江猪肉脯', category: '零食甜点', kcalPer100g: 342, proteinPer100g: 28.5, carbsPer100g: 36.0, fatPer100g: 9.2, unitName: '片', unitGrams: 30 },
    { id: 'food-snack-beef-jerky', name: '原味风干牛肉干', category: '零食甜点', kcalPer100g: 295, proteinPer100g: 45.0, carbsPer100g: 10.5, fatPer100g: 8.0, unitName: '小包', unitGrams: 30 },
    { id: 'food-snack-seaweed', name: '即食烤海苔（原味）', category: '零食甜点', kcalPer100g: 265, proteinPer100g: 36.0, carbsPer100g: 24.0, fatPer100g: 2.5, unitName: '小包', unitGrams: 5 },
    { id: 'food-snack-konjac', name: '香辣魔芋爽', category: '零食甜点', kcalPer100g: 122, proteinPer100g: 1.5, carbsPer100g: 11.0, fatPer100g: 8.0, unitName: '小包', unitGrams: 18 },
    { id: 'food-snack-latiao', name: '辣条/调味面制品', category: '零食甜点', kcalPer100g: 418, proteinPer100g: 7.5, carbsPer100g: 52.0, fatPer100g: 20.0, unitName: '小包', unitGrams: 30 },
    { id: 'food-snack-dried-jujube', name: '干红枣（去核）', category: '零食甜点', kcalPer100g: 276, proteinPer100g: 3.2, carbsPer100g: 67.5, fatPer100g: 0.5, unitName: '3颗', unitGrams: 25 },
    { id: 'food-snack-raisins', name: '葡萄干', category: '零食甜点', kcalPer100g: 302, proteinPer100g: 2.5, carbsPer100g: 74.0, fatPer100g: 0.4, unitName: '小把', unitGrams: 25 },
    { id: 'food-snack-dried-mango', name: '芒果干/果脯', category: '零食甜点', kcalPer100g: 325, proteinPer100g: 1.8, carbsPer100g: 78.0, fatPer100g: 0.8, unitName: '份', unitGrams: 30 },
    { id: 'food-snack-sweet-potato-dry', name: '倒蒸红薯干（无添加糖）', category: '零食甜点', kcalPer100g: 285, proteinPer100g: 3.5, carbsPer100g: 66.5, fatPer100g: 0.6, unitName: '小包', unitGrams: 35 },
    { id: 'food-snack-yolk-pastry', name: '蛋黄酥', category: '零食甜点', kcalPer100g: 418, proteinPer100g: 7.5, carbsPer100g: 45.0, fatPer100g: 23.0, unitName: '个', unitGrams: 55 },
    { id: 'food-snack-mooncake', name: '广式莲蓉蛋黄月饼', category: '零食甜点', kcalPer100g: 425, proteinPer100g: 7.0, carbsPer100g: 54.0, fatPer100g: 20.0, unitName: '半个', unitGrams: 75 },
    { id: 'food-snack-mungbean-cake', name: '绿豆糕', category: '零食甜点', kcalPer100g: 355, proteinPer100g: 6.5, carbsPer100g: 58.0, fatPer100g: 10.8, unitName: '块', unitGrams: 40 },
    { id: 'food-snack-tangyuan', name: '黑芝麻汤圆（煮熟）', category: '零食甜点', kcalPer100g: 248, proteinPer100g: 4.5, carbsPer100g: 36.0, fatPer100g: 9.5, unitName: '4个', unitGrams: 80 },
    { id: 'food-snack-zongzi-pork', name: '鲜肉粽子（熟）', category: '零食甜点', kcalPer100g: 215, proteinPer100g: 6.5, carbsPer100g: 32.0, fatPer100g: 6.8, unitName: '个', unitGrams: 140 },
    { id: 'food-snack-zongzi-sweet', name: '蜜枣/豆沙甜粽（熟）', category: '零食甜点', kcalPer100g: 195, proteinPer100g: 4.0, carbsPer100g: 42.0, fatPer100g: 1.2, unitName: '个', unitGrams: 140 },
    { id: 'food-snack-popcorn', name: '焦糖爆米花', category: '零食甜点', kcalPer100g: 432, proteinPer100g: 4.5, carbsPer100g: 74.0, fatPer100g: 13.0, unitName: '小桶', unitGrams: 50 },
    { id: 'food-snack-jelly-zero', name: '0卡魔芋果冻', category: '零食甜点', kcalPer100g: 4, proteinPer100g: 0.0, carbsPer100g: 1.0, fatPer100g: 0.0, unitName: '袋', unitGrams: 150 },
    { id: 'food-snack-freeze-strawberry', name: '冻干草莓脆（无糖）', category: '零食甜点', kcalPer100g: 342, proteinPer100g: 6.5, carbsPer100g: 75.0, fatPer100g: 1.8, unitName: '小包', unitGrams: 20 },

    // ==================== 8. 坚果油脂与酱料（18 项） ====================
    { id: 'food-almonds', name: '原味巴旦木/杏仁', category: '坚果油脂', kcalPer100g: 579, proteinPer100g: 21.2, carbsPer100g: 21.6, fatPer100g: 49.9, unitName: '小把', unitGrams: 20 },
    { id: 'food-walnuts', name: '原味核桃仁', category: '坚果油脂', kcalPer100g: 654, proteinPer100g: 15.2, carbsPer100g: 13.7, fatPer100g: 65.2, unitName: '小把', unitGrams: 20 },
    { id: 'food-cashews', name: '原味腰果', category: '坚果油脂', kcalPer100g: 553, proteinPer100g: 18.2, carbsPer100g: 30.2, fatPer100g: 43.8, unitName: '小把', unitGrams: 20 },
    { id: 'food-peanuts', name: '原味烘烤花生仁', category: '坚果油脂', kcalPer100g: 585, proteinPer100g: 24.4, carbsPer100g: 21.5, fatPer100g: 49.7, unitName: '小把', unitGrams: 20 },
    { id: 'food-sunflower-seeds', name: '原味葵花籽仁/瓜子仁', category: '坚果油脂', kcalPer100g: 584, proteinPer100g: 20.8, carbsPer100g: 20.0, fatPer100g: 51.5, unitName: '小把', unitGrams: 20 },
    { id: 'food-pistachios', name: '原味开心果仁（去壳）', category: '坚果油脂', kcalPer100g: 562, proteinPer100g: 20.2, carbsPer100g: 27.2, fatPer100g: 45.3, unitName: '小把', unitGrams: 20 },
    { id: 'food-macadamia', name: '夏威夷果仁（去壳）', category: '坚果油脂', kcalPer100g: 718, proteinPer100g: 7.9, carbsPer100g: 13.8, fatPer100g: 75.8, unitName: '5颗', unitGrams: 15 },
    { id: 'food-pecans', name: '碧根果仁（去壳）', category: '坚果油脂', kcalPer100g: 691, proteinPer100g: 9.2, carbsPer100g: 13.9, fatPer100g: 72.0, unitName: '小把', unitGrams: 20 },
    { id: 'food-peanut-butter', name: '纯花生酱（无糖）', category: '坚果油脂', kcalPer100g: 588, proteinPer100g: 25.0, carbsPer100g: 20.0, fatPer100g: 50.0, unitName: '勺', unitGrams: 15 },
    { id: 'food-sesame-paste', name: '纯芝麻酱', category: '坚果油脂', kcalPer100g: 618, proteinPer100g: 19.2, carbsPer100g: 17.0, fatPer100g: 53.0, unitName: '勺', unitGrams: 15 },
    { id: 'food-olive-oil', name: '橄榄油/烹调用油', category: '坚果油脂', kcalPer100g: 884, proteinPer100g: 0.0, carbsPer100g: 0.0, fatPer100g: 100.0, unitName: '汤匙', unitGrams: 10 },
    { id: 'food-butter', name: '无盐黄油', category: '坚果油脂', kcalPer100g: 717, proteinPer100g: 0.9, carbsPer100g: 0.1, fatPer100g: 81.1, unitName: '小块', unitGrams: 10 },
    { id: 'food-mayo', name: '蛋黄酱/普通沙拉酱', category: '坚果油脂', kcalPer100g: 680, proteinPer100g: 1.0, carbsPer100g: 3.0, fatPer100g: 74.0, unitName: '勺', unitGrams: 15 },
    { id: 'food-vinaigrette', name: '油醋汁（低脂/0脂）', category: '坚果油脂', kcalPer100g: 68, proteinPer100g: 1.0, carbsPer100g: 8.5, fatPer100g: 3.2, unitName: '勺', unitGrams: 20 },
    { id: 'food-oyster-sauce', name: '蚝油', category: '坚果油脂', kcalPer100g: 73, proteinPer100g: 2.0, carbsPer100g: 16.0, fatPer100g: 0.2, unitName: '勺', unitGrams: 15 },
    { id: 'food-ketchup', name: '番茄酱/番茄沙司', category: '坚果油脂', kcalPer100g: 112, proteinPer100g: 1.7, carbsPer100g: 25.8, fatPer100g: 0.2, unitName: '勺', unitGrams: 15 },
    { id: 'food-chili-oil', name: '老干妈/油泼辣子', category: '坚果油脂', kcalPer100g: 660, proteinPer100g: 5.5, carbsPer100g: 10.0, fatPer100g: 66.5, unitName: '勺', unitGrams: 15 },
    { id: 'food-fermented-tofu', name: '腐乳（红方/白方）', category: '坚果油脂', kcalPer100g: 148, proteinPer100g: 12.0, carbsPer100g: 6.5, fatPer100g: 8.2, unitName: '块', unitGrams: 15 },

    // ==================== 9. 补剂饮品（24 项） ====================
    { id: 'food-whey', name: '乳清蛋白粉（干）', category: '补剂饮品', kcalPer100g: 390, proteinPer100g: 78.0, carbsPer100g: 8.0, fatPer100g: 5.0, unitName: '勺', unitGrams: 30 },
    { id: 'food-iso-whey', name: '分离乳清蛋白粉（干）', category: '补剂饮品', kcalPer100g: 370, proteinPer100g: 86.0, carbsPer100g: 3.0, fatPer100g: 1.5, unitName: '勺', unitGrams: 30 },
    { id: 'food-casein', name: '酪蛋白粉/缓释蛋白（干）', category: '补剂饮品', kcalPer100g: 365, proteinPer100g: 76.0, carbsPer100g: 9.0, fatPer100g: 2.5, unitName: '勺', unitGrams: 30 },
    { id: 'food-protein-bar', name: '健身蛋白棒', category: '补剂饮品', kcalPer100g: 365, proteinPer100g: 32.0, carbsPer100g: 36.0, fatPer100g: 11.0, unitName: '根', unitGrams: 60 },
    { id: 'food-protein-shake-rtd', name: '瓶装即饮蛋白奶昔', category: '补剂饮品', kcalPer100g: 62, proteinPer100g: 7.5, carbsPer100g: 4.5, fatPer100g: 1.5, unitName: '瓶', unitGrams: 330 },
    { id: 'food-americano', name: '冰美式咖啡（无糖）', category: '补剂饮品', kcalPer100g: 2, proteinPer100g: 0.1, carbsPer100g: 0.0, fatPer100g: 0.0, unitName: '大杯', unitGrams: 400 },
    { id: 'food-latte', name: '拿铁咖啡（无糖全脂奶）', category: '补剂饮品', kcalPer100g: 42, proteinPer100g: 2.2, carbsPer100g: 3.3, fatPer100g: 2.3, unitName: '大杯', unitGrams: 400 },
    { id: 'food-flat-white', name: '馥芮白/澳白（无糖全脂奶）', category: '补剂饮品', kcalPer100g: 48, proteinPer100g: 2.5, carbsPer100g: 3.8, fatPer100g: 2.6, unitName: '中杯', unitGrams: 350 },
    { id: 'food-caramel-macchiato', name: '焦糖玛奇朵（标准糖全脂奶）', category: '补剂饮品', kcalPer100g: 62, proteinPer100g: 2.0, carbsPer100g: 8.8, fatPer100g: 2.0, unitName: '大杯', unitGrams: 450 },
    { id: 'food-coconut-latte', name: '瑞幸生椰拿铁（冰，不另外加糖）', category: '补剂饮品', kcalPer100g: 39, proteinPer100g: 0.8, carbsPer100g: 3.8, fatPer100g: 2.4, unitName: '大杯', unitGrams: 450 },
    { id: 'food-thick-milk-latte', name: '瑞幸厚乳拿铁（不另外加糖）', category: '补剂饮品', kcalPer100g: 52, proteinPer100g: 2.2, carbsPer100g: 4.8, fatPer100g: 2.7, unitName: '大杯', unitGrams: 450 },
    { id: 'food-oat-latte', name: '燕麦拿铁（无糖）', category: '补剂饮品', kcalPer100g: 38, proteinPer100g: 0.8, carbsPer100g: 5.8, fatPer100g: 1.2, unitName: '大杯', unitGrams: 400 },
    { id: 'food-chagee-boya', name: '霸王茶姬伯牙绝弦（不另外加糖）', category: '补剂饮品', kcalPer100g: 29, proteinPer100g: 0.9, carbsPer100g: 1.5, fatPer100g: 2.3, unitName: '中杯', unitGrams: 450 },
    { id: 'food-heytea-fruit', name: '喜茶多肉葡萄/果茶（不另外加糖）', category: '补剂饮品', kcalPer100g: 28, proteinPer100g: 0.3, carbsPer100g: 6.6, fatPer100g: 0.1, unitName: '杯', unitGrams: 500 },
    { id: 'food-unsweetened-tea', name: '无糖乌龙茶/绿茶（东方树叶等）', category: '补剂饮品', kcalPer100g: 0, proteinPer100g: 0.0, carbsPer100g: 0.0, fatPer100g: 0.0, unitName: '瓶', unitGrams: 500 },
    { id: 'food-cola-regular', name: '可口可乐/含糖汽水', category: '补剂饮品', kcalPer100g: 43, proteinPer100g: 0.0, carbsPer100g: 10.6, fatPer100g: 0.0, unitName: '罐', unitGrams: 330 },
    { id: 'food-cola-zero', name: '无糖可乐/气泡水', category: '补剂饮品', kcalPer100g: 0, proteinPer100g: 0.0, carbsPer100g: 0.0, fatPer100g: 0.0, unitName: '罐', unitGrams: 330 },
    { id: 'food-milk-tea-regular', name: '珍珠奶茶（标准糖）', category: '补剂饮品', kcalPer100g: 78, proteinPer100g: 1.2, carbsPer100g: 13.5, fatPer100g: 2.2, unitName: '杯', unitGrams: 500 },
    { id: 'food-milk-tea-light', name: '轻乳茶/鲜奶茶（少糖去奶盖）', category: '补剂饮品', kcalPer100g: 46, proteinPer100g: 1.4, carbsPer100g: 6.5, fatPer100g: 1.6, unitName: '杯', unitGrams: 450 },
    { id: 'food-orange-juice', name: '100%纯橙汁/鲜榨果汁', category: '补剂饮品', kcalPer100g: 45, proteinPer100g: 0.7, carbsPer100g: 10.4, fatPer100g: 0.2, unitName: '杯', unitGrams: 300 },
    { id: 'food-coconut-water', name: '100%纯椰子水/椰青水', category: '补剂饮品', kcalPer100g: 19, proteinPer100g: 0.2, carbsPer100g: 4.5, fatPer100g: 0.0, unitName: '瓶', unitGrams: 330 },
    { id: 'food-sports-drink', name: '电解质运动饮料（宝矿力等）', category: '补剂饮品', kcalPer100g: 26, proteinPer100g: 0.0, carbsPer100g: 6.5, fatPer100g: 0.0, unitName: '瓶', unitGrams: 500 },
    { id: 'food-beer-regular', name: '普通拉格啤酒（约4%酒精度）', category: '补剂饮品', kcalPer100g: 42, proteinPer100g: 0.5, carbsPer100g: 3.5, fatPer100g: 0.0, alcoholPer100g: 3.6, unitName: '听', unitGrams: 330 },
    { id: 'food-red-wine', name: '干红葡萄酒（约13%酒精度）', category: '补剂饮品', kcalPer100g: 85, proteinPer100g: 0.1, carbsPer100g: 2.6, fatPer100g: 0.0, alcoholPer100g: 10.6, unitName: '杯', unitGrams: 150 }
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
      id: 'combo-breakfast-chinese',
      name: '中式快手控卡早餐（包子+豆浆+水煮蛋）',
      mealType: 'breakfast',
      items: [
        { foodId: 'food-baozi-pork', grams: 80 },
        { foodId: 'food-soymilk', grams: 300 },
        { foodId: 'food-egg-boiled', grams: 50 }
      ]
    },
    {
      id: 'combo-breakfast-toast-coffee',
      name: '打工人全麦吐司早餐（吐司+煎蛋+无糖拿铁）',
      mealType: 'breakfast',
      items: [
        { foodId: 'food-wholewheat-bread', grams: 80 },
        { foodId: 'food-egg-fried', grams: 50 },
        { foodId: 'food-latte', grams: 400 }
      ]
    },
    {
      id: 'combo-breakfast-corn-yogurt',
      name: '清爽低脂早餐（甜玉米+希腊酸奶+蓝莓）',
      mealType: 'breakfast',
      items: [
        { foodId: 'food-corn', grams: 120 },
        { foodId: 'food-greek-yogurt', grams: 150 },
        { foodId: 'food-blueberry', grams: 80 }
      ]
    },
    {
      id: 'combo-lunch-chicken',
      name: '减脂鸡胸标准午餐',
      mealType: 'lunch',
      items: [
        { foodId: 'food-rice-cooked', grams: 180 },
        { foodId: 'food-chicken-cooked', grams: 150 },
        { foodId: 'food-broccoli', grams: 180 }
      ]
    },
    {
      id: 'combo-lunch-homestyle',
      name: '中式家常均衡午餐（米饭+番茄炒蛋+青椒肉丝）',
      mealType: 'lunch',
      items: [
        { foodId: 'food-rice-cooked', grams: 150 },
        { foodId: 'food-dish-tomato-egg', grams: 150 },
        { foodId: 'food-dish-pepper-pork', grams: 150 }
      ]
    },
    {
      id: 'combo-lunch-mcd-cut',
      name: '麦当劳控卡午餐（板烧鸡腿堡+无糖可乐）',
      mealType: 'lunch',
      items: [
        { foodId: 'food-mcd-gc-burger', grams: 195 },
        { foodId: 'food-cola-zero', grams: 330 }
      ]
    },
    {
      id: 'combo-lunch-subway',
      name: '赛百味高蛋白轻食午餐（烤鸡胸+无糖茶）',
      mealType: 'lunch',
      items: [
        { foodId: 'food-subway-chicken', grams: 230 },
        { foodId: 'food-unsweetened-tea', grams: 500 }
      ]
    },
    {
      id: 'combo-lunch-cantonese',
      name: '广式控脂午餐（白切鸡去皮+蚝油生菜+米饭）',
      mealType: 'lunch',
      items: [
        { foodId: 'food-dish-white-cut-chicken-skinless', grams: 150 },
        { foodId: 'food-dish-oyster-lettuce', grams: 180 },
        { foodId: 'food-rice-cooked', grams: 150 }
      ]
    },
    {
      id: 'combo-lunch-sichuan-cut',
      name: '川味控卡午餐（水煮牛肉沥汤+米饭+拍黄瓜）',
      mealType: 'lunch',
      items: [
        { foodId: 'food-dish-boiled-beef', grams: 180 },
        { foodId: 'food-rice-cooked', grams: 150 },
        { foodId: 'food-dish-cucumber-salad', grams: 150 }
      ]
    },
    {
      id: 'combo-dinner-beef',
      name: '增肌牛肉红薯晚餐',
      mealType: 'dinner',
      items: [
        { foodId: 'food-sweet-potato', grams: 200 },
        { foodId: 'food-beef-lean-cooked', grams: 150 },
        { foodId: 'food-lettuce', grams: 160 }
      ]
    },
    {
      id: 'combo-dinner-fish',
      name: '高蛋白低脂晚餐（清蒸鲈鱼+蒜蓉西兰花+杂粮饭）',
      mealType: 'dinner',
      items: [
        { foodId: 'food-brown-rice-cooked', grams: 150 },
        { foodId: 'food-dish-steamed-bass', grams: 150 },
        { foodId: 'food-dish-garlic-broccoli', grams: 180 }
      ]
    },
    {
      id: 'combo-dinner-shrimp-soba',
      name: '清爽荞麦面晚餐（荞麦面+白灼虾仁+菠菜）',
      mealType: 'dinner',
      items: [
        { foodId: 'food-soba-cooked', grams: 180 },
        { foodId: 'food-shrimp-cooked', grams: 140 },
        { foodId: 'food-spinach', grams: 150 }
      ]
    },
    {
      id: 'combo-dinner-drumstick-cut',
      name: '日常卤鸡腿晚餐（琵琶腿2只+紫菜蛋花汤+杂粮饭）',
      mealType: 'dinner',
      items: [
        { foodId: 'food-chicken-drumstick-cooked', grams: 140 },
        { foodId: 'food-dish-seaweed-egg-soup', grams: 250 },
        { foodId: 'food-brown-rice-cooked', grams: 150 }
      ]
    },
    {
      id: 'combo-post-workout',
      name: '练后蛋白粉 + 香蕉',
      mealType: 'snack',
      items: [
        { foodId: 'food-whey', grams: 30 },
        { foodId: 'food-banana', grams: 100 }
      ]
    },
    {
      id: 'combo-afternoon-tea',
      name: '下午茶控卡加餐（冰美式+即食鸡胸肉肠+苹果）',
      mealType: 'snack',
      items: [
        { foodId: 'food-americano', grams: 400 },
        { foodId: 'food-chicken-sausage-fit', grams: 50 },
        { foodId: 'food-apple', grams: 180 }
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
