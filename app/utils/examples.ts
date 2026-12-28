function image(folder: string, file: string): string {
  const name = encodeURIComponent(file)
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${folder}/${name}/500px-${name}`
}

/** In the order of the items in the locale files. Every image is CC0 or in the public domain. */
export const EXAMPLE_IMAGES = {
  seasons: [
    image('7/74', 'Cherry_blossom_in_Fukuokazeki_sakura_park.JPG'),
    image('4/47', 'Carters_Beach-_Sand.jpg'),
    image('a/aa', 'Maple_Trees_by_Creek.jpg'),
    image('d/d9', 'Canada_winter_landscape.jpg'),
  ],
  pizza: [
    image('b/be', 'Agaricus_bisporus_(1).jpg'),
    image('8/8a', 'Pepperoni_pizza-_boella_co._2024-02-17.jpg'),
    image('a/a9', 'Ham_(4).jpg'),
    image('5/5c', 'Pineapple_fruit_2.jpg'),
    image('5/51', 'Green_olives.jpg'),
    image('9/93', 'ARS_red_onion.jpg'),
    image('8/87', 'Red-Pepper.jpg'),
    image('f/fa', 'Cheese_46_bg_060106.jpg'),
    image('c/c2', 'Jeunes_pousses_d\'épinards.jpg'),
    image('b/bc', 'Seachicken_mild_hagoromofoods001t.jpg'),
  ],
  fruits: [
    image('0/07', 'Honeycrisp-Apple.jpg'),
    image('a/af', 'Bananas_(Alabama_Extension).jpg'),
    image('4/40', 'Bing_Cherries_(USDA_ARS).jpg'),
    image('0/06', 'Autumn_Royal_grapes.jpg'),
    image('9/91', 'Kiwis_in_a_pile.jpg'),
    image('f/f8', 'Whole-Lemon.jpg'),
    image('f/fb', 'Carabao_mangoes_(Philippines).jpg'),
    image('4/43', 'Ambersweet_oranges.jpg'),
    image('c/c2', 'White-Peaches-Bunch.jpg'),
    image('c/cf', 'Pears.jpg'),
    image('5/5c', 'Pineapple_fruit_2.jpg'),
    image('0/03', 'Plums_(Unsplash_vl3KF_I8gFw).jpg'),
    image('9/91', '3-himbeeren-1.jpg'),
    image('4/40', 'Box_of_Strawberries_(Unsplash).jpg'),
    image('c/cc', 'Watermelon_seedless.jpg'),
  ],
}
