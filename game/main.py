# ================================
# Point d'entrée principal du jeu
# ================================
# asyncio.run() permet au même code de tourner sur bureau et dans un navigateur (pygbag).
import asyncio

from chasse_express import main

if __name__ == '__main__':
    asyncio.run(main())
