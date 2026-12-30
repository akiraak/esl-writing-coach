// 画面資料と操作見本で共通の、通りに並ぶ家。本文は表示見本用。
{
  const lots = document.querySelector('.lots')
  const homes = [
    {
      name: 'Emma', topic: 'Walking to Work',
      paragraphs: [
        'Every morning, I used to wait ten minutes for a bus to take me six blocks. Now I walk to work. For a short trip like mine, walking is a better choice.',
        'First, walking saves money. I used to spend four dollars a day on bus tickets. Now I put that money aside for my weekend grocery shopping. Second, the walk helps me wake up. By the time I reach the office, I feel ready for my first meeting.',
        'In short, walking to work is good for both my budget and my energy.',
      ],
    },
    {
      name: 'Rosa', topic: 'A Garden for Our Neighborhood',
      paragraphs: [
        'There is an empty lot next to our library. I think we should turn it into a community garden because it would bring neighbors together and give families fresh food.',
        'First, a garden would give people a reason to meet. For example, my neighbor taught me how to grow tomatoes on my balcony. Now we talk almost every day.',
        'Second, families could grow vegetables that cost a lot at the store. A single cucumber plant can produce enough cucumbers for several summer salads.',
        'A community garden would turn an empty space into a place where people could share food and friendship.',
      ],
    },
    {
      name: 'Ken', topic: 'A Car-Free Sunday',
      paragraphs: [
        'On Sundays, the street in front of our school is almost empty. The city should close it to cars for one afternoon each week so that children can play, families can exercise, and neighbors can meet.',
        'First, children would have a safe place to play. My daughter could practice riding her bicycle without worrying about traffic.',
        'Second, parents could exercise with their children. For example, my son and I could skate together after lunch.',
        'Finally, neighbors would have time to get to know each other. Last year, we met three families during a street festival and started a weekend soccer group.',
        'Closing the street for a few hours would make our neighborhood a safer, healthier, and friendlier place.',
      ],
    },
    {
      name: 'Yuki', topic: 'Studying with a Friend',
      paragraphs: [
        'When I prepare for a difficult test, I like to study with a friend. We help each other understand the material and stay focused.',
        'First, explaining an idea to someone else shows me what I still need to learn. Yesterday, I tried to explain a math problem to my friend and noticed a mistake in my notes. Second, we keep each other on task. We put our phones away and agree to work for thirty minutes before taking a break.',
        'For me, studying with a friend makes each study session more useful.',
      ],
    },
    {
      name: 'Omar', topic: 'Should small shops stay open late?',
      paragraphs: ['Small shops should stay open late. One reason is that many people work until six.'],
      next: '仕事帰りのお客さんの例を 1 文で',
    },
  ]

  const preview = document.createElement('dialog')
  preview.className = 'house-preview'
  preview.setAttribute('aria-labelledby', 'house-topic')
  document.body.append(preview)

  function openHome(home) {
    const label = document.createElement('b')
    label.textContent = home.name + ' の家　' + (home.next ? '建てかけ' : '完成')
    const title = document.createElement('h2')
    title.id = 'house-topic'
    title.lang = 'en'
    title.textContent = home.topic
    preview.replaceChildren(label, title)
    for (const paragraph of home.paragraphs) {
      const p = document.createElement('p')
      p.lang = 'en'
      p.textContent = paragraph
      preview.append(p)
    }
    if (home.next) {
      const field = document.createElement('label')
      field.textContent = home.next
      const input = document.createElement('textarea')
      input.lang = 'en'
      input.rows = 2
      field.append(input)
      const note = document.createElement('small')
      note.textContent = '操作見本のため、入力内容は保存されません。'
      preview.append(field, note)
    }
    const close = document.createElement('button')
    close.textContent = '街に戻る'
    close.onclick = () => preview.close()
    preview.append(close)
    preview.showModal()
  }

  for (const home of homes) {
    const button = document.createElement('button')
    const sign = document.createElement('span')
    const action = home.next ? '続きを書く' : '読み返す'
    button.setAttribute('aria-label', home.name + ' の家　' + home.topic + '　' + action)
    button.setAttribute('aria-haspopup', 'dialog')
    button.title = home.topic + '　' + action
    sign.textContent = home.next ? action : home.name
    if (home.next) button.className = 'unfinished'
    button.append(sign)
    button.onclick = () => openHome(home)
    lots.append(button)
  }
}
