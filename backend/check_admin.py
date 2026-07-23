import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv
import os
import bcrypt
import certifi

load_dotenv('.env')

async def main():
    client = AsyncIOMotorClient(os.environ['MONGO_URL'], tlsCAFile=certifi.where())
    db = client[os.environ['DB_NAME']]
    
    admins = await db.admins.find({}, {'_id': 0, 'password': 0}).to_list(100)
    print(f"Admins found: {len(admins)}")
    for a in admins:
        print(f"  - {a}")
    
    client.close()

asyncio.run(main())
